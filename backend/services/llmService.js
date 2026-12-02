import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { z } from 'zod';
import { env } from '../config/env.js';
import { Setting } from '../models/index.js';

const ParsedOrderSchema = z.object({
  customerName: z.string().min(2),
  productQuery: z.string().min(2),
  quantity: z.number().int().positive(),
  daysUntilDue: z.number().int().min(1).max(365),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional().default('MEDIUM'),
});

async function getActiveGeminiClient() {
  const settings = await Setting.findOne({ key: 'GLOBAL' }).lean();
  if (settings && settings.geminiEnabled === false) return null;
  if (!env.geminiApiKey || env.geminiApiKey.trim() === '') return null;

  return new ChatGoogleGenerativeAI({
    apiKey: env.geminiApiKey,
    model: env.geminiModel || 'gemini-2.0-flash',
    temperature: 0.1,
    maxRetries: 1,
  });
}

/**
 * Rule-based deterministic fallback parser for plain-English orders.
 * Handles prompts like: "ABC Technologies requires 500 laptops within 12 days."
 */
export function fallbackParseNaturalLanguageOrder(prompt, knownCustomers = [], knownProducts = []) {
  const clean = (prompt || '').trim();
  if (!clean) {
    throw new Error('Order prompt cannot be empty');
  }

  // Extract quantity + product hint
  const qtyMatch = clean.match(/(\d+)\s+(?:units?\s+of\s+)?([a-zA-Z0-9\s\-"]+?)(\s+(?:within|by|in|before|for|due|$))/i);
  let quantity = 10;
  let productQuery = '';

  if (qtyMatch) {
    quantity = parseInt(qtyMatch[1], 10);
    productQuery = qtyMatch[2].trim();
  } else {
    const anyNum = clean.match(/\b(\d+)\b/);
    if (anyNum) quantity = parseInt(anyNum[1], 10);
  }

  // Match known product by name or alias
  let matchedProduct = knownProducts.find((p) => {
    const lower = clean.toLowerCase();
    if (lower.includes(p.name.toLowerCase())) return true;
    return (p.aliases || []).some((a) => lower.includes(a.toLowerCase()));
  });

  if (!matchedProduct && productQuery) {
    matchedProduct = knownProducts.find(
      (p) =>
        p.name.toLowerCase().includes(productQuery.toLowerCase()) ||
        (p.aliases || []).some((a) => productQuery.toLowerCase().includes(a.toLowerCase()))
    );
  }

  // Match known customer or extract prefix before requires/needs/wants/ordered
  let matchedCustomer = knownCustomers.find((c) => clean.toLowerCase().includes(c.name.toLowerCase()));
  let customerName = matchedCustomer?.name || '';

  if (!customerName) {
    const custMatch = clean.match(/^([A-Z][A-Za-z0-9\s&.,'-]+?)\s+(?:requires|needs|ordered|wants|requests)/i);
    customerName = custMatch ? custMatch[1].trim() : knownCustomers[0]?.name || 'Enterprise Client';
  }

  // Days until due
  const daysMatch = clean.match(/(?:within|in)\s+(\d+)\s+days?/i);
  const weeksMatch = clean.match(/(?:within|in)\s+(\d+)\s+weeks?/i);
  let daysUntilDue = 10;
  if (daysMatch) daysUntilDue = parseInt(daysMatch[1], 10);
  else if (weeksMatch) daysUntilDue = parseInt(weeksMatch[1], 10) * 7;

  const urgent = /urgent|asap|critical|immediately|priority/i.test(clean);

  const parsed = ParsedOrderSchema.parse({
    customerName,
    productQuery: matchedProduct?.name || productQuery || knownProducts[0]?.name || 'Laptop',
    quantity: Math.max(1, quantity),
    daysUntilDue: Math.max(1, daysUntilDue),
    priority: urgent ? 'HIGH' : 'MEDIUM',
  });

  return {
    ...parsed,
    matchedCustomerId: matchedCustomer?._id || null,
    matchedProductId: matchedProduct?._id || null,
    sourceType: 'NL_FALLBACK',
  };
}

/**
 * Parses a plain-English order via Gemini API with Zod validation and rule-based fallback.
 */
export async function parseNaturalLanguageOrder(prompt, knownCustomers = [], knownProducts = []) {
  try {
    const client = await getActiveGeminiClient();
    if (!client) {
      return fallbackParseNaturalLanguageOrder(prompt, knownCustomers, knownProducts);
    }

    const customerList = knownCustomers.map((c) => c.name).join(', ');
    const productList = knownProducts.map((p) => `${p.name} (aliases: ${(p.aliases || []).join(', ')})`).join('; ');

    const systemInstruction = [
      'Extract enterprise order fields into strict JSON only (no markdown fences).',
      `Known customers: ${customerList}`,
      `Known products: ${productList}`,
      'Schema: {"customerName": string, "productQuery": string, "quantity": integer > 0, "daysUntilDue": integer >= 1, "priority": "LOW"|"MEDIUM"|"HIGH"|"CRITICAL"}',
    ].join('\n');

    const response = await client.invoke([
      { role: 'system', content: systemInstruction },
      { role: 'user', content: prompt },
    ]);

    const rawText = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Gemini output did not contain JSON');

    const candidate = JSON.parse(jsonMatch[0]);
    const validated = ParsedOrderSchema.parse(candidate);

    const matchedCustomer = knownCustomers.find((c) =>
      c.name.toLowerCase().includes(validated.customerName.toLowerCase()) ||
      validated.customerName.toLowerCase().includes(c.name.toLowerCase())
    );
    const matchedProduct = knownProducts.find((p) => {
      const q = validated.productQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        q.includes(p.name.toLowerCase()) ||
        (p.aliases || []).some((a) => q.includes(a.toLowerCase()) || a.toLowerCase().includes(q))
      );
    });

    return {
      ...validated,
      customerName: matchedCustomer?.name || validated.customerName,
      productQuery: matchedProduct?.name || validated.productQuery,
      matchedCustomerId: matchedCustomer?._id || null,
      matchedProductId: matchedProduct?._id || null,
      sourceType: 'NL_GEMINI',
    };
  } catch {
    return fallbackParseNaturalLanguageOrder(prompt, knownCustomers, knownProducts);
  }
}

/**
 * Generates an explanation for the Procurement Agent's deterministic vendor ranking.
 */
export async function explainVendorSelection({ materialName, shortageQty, selectedVendor, alternatives = [] }) {
  const deterministicExplanation = `${selectedVendor.supplierName} was selected for ${shortageQty} units of ${materialName} with a weighted score of ${selectedVendor.weightedScore.toFixed(2)} (₹${selectedVendor.unitPrice}/unit, ${selectedVendor.leadDays}-day lead time, rating ${selectedVendor.rating}/5). ${
    selectedVendor.meetsDeadline
      ? 'This vendor meets the production deadline.'
      : 'Warning: this vendor cannot meet the tight deadline and was selected as the fastest available fallback.'
  } ${
    alternatives.length > 0
      ? `Next-best alternative: ${alternatives[0].supplierName} (score ${alternatives[0].weightedScore.toFixed(2)}, ₹${alternatives[0].unitPrice}/unit).`
      : ''
  }`.trim();

  try {
    const client = await getActiveGeminiClient();
    if (!client) return { explanation: deterministicExplanation, provider: 'RULE_FALLBACK' };

    const res = await client.invoke([
      {
        role: 'system',
        content:
          'You are an enterprise procurement advisor. Explain in 2 concise sentences why the top-scored vendor was chosen using ONLY the exact numbers provided. Do not invent numbers.',
      },
      {
        role: 'user',
        content: JSON.stringify({ materialName, shortageQty, selectedVendor, nextBest: alternatives[0] || null }),
      },
    ]);
    const text = String(res.content || '').trim();
    if (text.length < 20 || text.length > 600) {
      return { explanation: deterministicExplanation, provider: 'RULE_FALLBACK' };
    }
    return { explanation: text, provider: 'GEMINI' };
  } catch {
    return { explanation: deterministicExplanation, provider: 'RULE_FALLBACK' };
  }
}

/**
 * Generates an executive management summary for the Orchestrator's consolidated output.
 */
export async function generateManagementSummary(report) {
  const deterministicSummary = [
    `Order ${report.orderId} (${report.quantity}x ${report.productName} for ${report.customerName}) completed multi-agent orchestration.`,
    `Inventory identified ${report.shortageCount} material shortage(s). Procurement drafted ${report.poCount} PO(s) totaling ₹${Number(report.totalPoAmount || 0).toLocaleString('en-IN')}.`,
    `Transport planned ${report.shipmentCount} shipment(s) costing ₹${Number(report.totalFreightCost || 0).toLocaleString('en-IN')}.`,
    `Finance flagged ${report.anomalyCount} issue(s); Operations rated schedule ${report.operationsStatus} (${report.slackDays}d slack).`,
    `Approval status: ${report.approvalDecisionSummary}.`,
  ].join(' ');

  try {
    const client = await getActiveGeminiClient();
    if (!client) return { summary: deterministicSummary, provider: 'RULE_FALLBACK' };

    const res = await client.invoke([
      {
        role: 'system',
        content:
          'You are an enterprise COO summarizing multi-agent order orchestration results in 3 crisp sentences using ONLY the supplied facts and INR figures.',
      },
      { role: 'user', content: JSON.stringify(report) },
    ]);
    const text = String(res.content || '').trim();
    if (text.length < 30 || text.length > 900) {
      return { summary: deterministicSummary, provider: 'RULE_FALLBACK' };
    }
    return { summary: text, provider: 'GEMINI' };
  } catch {
    return { summary: deterministicSummary, provider: 'RULE_FALLBACK' };
  }
}

/**
 * Generates executive dashboard insights from live KPIs.
 */
export async function generateBusinessInsights(kpis) {
  const insights = [];
  if (kpis.lowStockAlerts > 0) {
    insights.push(`${kpis.lowStockAlerts} inventory material(s) are below reorder point and require replenishment monitoring.`);
  }
  if (kpis.flaggedTransactions > 0) {
    insights.push(`${kpis.flaggedTransactions} financial transaction(s) triggered price-spike or duplicate-PO anomaly rules.`);
  }
  if (kpis.delayedOrders > 0 || kpis.atRiskOrders > 0) {
    insights.push(`${kpis.delayedOrders} delayed and ${kpis.atRiskOrders} at-risk order(s) need operations bottleneck review.`);
  }
  if (kpis.pendingApprovals > 0) {
    insights.push(`${kpis.pendingApprovals} human approval item(s) are awaiting Manager or Director sign-off.`);
  }
  const fallback = insights.length ? insights.join(' ') : 'All enterprise supply-chain, finance, and operations metrics are operating within healthy thresholds.';

  try {
    const client = await getActiveGeminiClient();
    if (!client) return { insights: fallback, provider: 'RULE_FALLBACK' };

    const res = await client.invoke([
      {
        role: 'system',
        content: 'Provide 3 short bulleted executive insights based strictly on the provided enterprise KPIs.',
      },
      { role: 'user', content: JSON.stringify(kpis) },
    ]);
    const text = String(res.content || '').trim();
    if (text.length < 20 || text.length > 1200) {
      return { insights: fallback, provider: 'RULE_FALLBACK' };
    }
    return { insights: text, provider: 'GEMINI' };
  } catch {
    return { insights: fallback, provider: 'RULE_FALLBACK' };
  }
}
