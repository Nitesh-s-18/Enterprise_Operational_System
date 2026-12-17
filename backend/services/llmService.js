import mongoose from 'mongoose';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { z } from 'zod';
import { env } from '../config/env.js';
import { Setting } from '../models/index.js';

const VALID_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

function normalizePriority(val, rawPrompt = '') {
  const s = String(val || '').trim().toUpperCase();
  if (VALID_PRIORITIES.includes(s)) return s;
  if (/CRIT|ASAP|IMMEDIATE/.test(s)) return 'CRITICAL';
  if (/URGENT|HIGH/.test(s)) return 'HIGH';
  if (/LOW/.test(s)) return 'LOW';
  if (/critical|asap|immediately/i.test(rawPrompt)) return 'CRITICAL';
  if (/urgent|high\s*priority/i.test(rawPrompt)) return 'HIGH';
  return 'MEDIUM';
}

function parseQuantityValue(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.max(1, Math.round(val));
  const cleaned = String(val ?? '').replace(/,/g, '').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : NaN;
}

const ParsedOrderSchema = z.object({
  customerName: z.string().nullable().optional().transform((v) => {
    const s = String(v ?? '').trim();
    return /^(null|none|n\/a|unknown|unspecified)$/i.test(s) ? '' : s;
  }),
  productQuery: z.string().min(1).transform((v) => v.trim()),
  quantity: z.preprocess(parseQuantityValue, z.number().int().positive()),
  daysUntilDue: z.coerce.number().int().min(0).max(365).optional(),
  dueDate: z.string().nullable().optional(),
  priority: z.string().optional(),
});

let cachedGlobalSetting = null;
const insightsCache = new Map();

async function getGlobalSettingsCached() {
  if (mongoose.connection.readyState !== 1) return null;
  if (env.nodeEnv !== 'test' && cachedGlobalSetting && cachedGlobalSetting.expiresAt > Date.now()) {
    return cachedGlobalSetting.value;
  }
  try {
    const settings = await Setting.findOne({ key: 'GLOBAL' }).lean();
    if (env.nodeEnv !== 'test') {
      cachedGlobalSetting = { value: settings, expiresAt: Date.now() + 15000 };
    }
    return settings;
  } catch {
    return null;
  }
}

/**
 * Returns the active LLM client (prefers Groq if GROQ_API_KEY is set, otherwise Gemini).
 * Falls back cleanly to null (deterministic rules) if neither key is configured or AI is disabled.
 */
async function getActiveLlmClient() {
  const settings = await getGlobalSettingsCached();
  if (settings && settings.geminiEnabled === false) return null;

  if (env.groqApiKey && env.groqApiKey.trim() !== '') {
    return {
      provider: 'GROQ',
      nlSource: 'NL_GROQ',
      async invoke(messages, { jsonMode = false } = {}) {
        const payload = {
          model: env.groqModel || 'openai/gpt-oss-20b',
          temperature: 0.1,
          messages,
        };
        if (jsonMode) {
          payload.response_format = { type: 'json_object' };
        }
        const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.groqApiKey.trim()}`,
          },
          signal: AbortSignal.timeout(8000),
          body: JSON.stringify(payload),
        });
        if (!resp.ok) {
          const errText = await resp.text();
          throw new Error(`Groq API error ${resp.status}: ${errText}`);
        }
        const json = await resp.json();
        return { content: json.choices?.[0]?.message?.content || '' };
      },
    };
  }

  if (env.geminiApiKey && env.geminiApiKey.trim() !== '') {
    const gemini = new ChatGoogleGenerativeAI({
      apiKey: env.geminiApiKey.trim(),
      model: env.geminiModel || 'gemini-2.0-flash',
      temperature: 0.1,
      maxRetries: 1,
    });
    return {
      provider: 'GEMINI',
      nlSource: 'NL_GEMINI',
      invoke: (messages) => gemini.invoke(messages),
    };
  }

  return null;
}

const STOP_WORDS = new Set(['ltd', 'limited', 'inc', 'corp', 'co', 'pvt', 'systems', 'technologies', 'manufacturing', 'enterprise', 'pro', 'industrial']);

function findBestMatch(query, items, getSearchStrings) {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2 || !items.length) return null;

  const exact = items.find((item) => getSearchStrings(item).some((s) => s.toLowerCase() === q));
  if (exact) return exact;

  const includesMatch = items.find((item) =>
    getSearchStrings(item).some((s) => {
      const sl = s.toLowerCase();
      return sl.includes(q) || (sl.length >= 2 && q.includes(sl));
    })
  );
  if (includesMatch) return includesMatch;

  const qTokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  if (!qTokens.length) return null;

  let best = null;
  let bestScore = 0;
  for (const item of items) {
    const candidateText = getSearchStrings(item).join(' ').toLowerCase();
    const candidateTokens = new Set(candidateText.split(/[^a-z0-9]+/).filter((t) => t.length >= 2));
    let score = 0;
    for (const tok of qTokens) {
      if (candidateTokens.has(tok) || candidateText.includes(tok)) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return bestScore > 0 ? best : null;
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

  const normalizedNums = clean.replace(/(\d),(\d{3})/g, '$1$2');
  const qtyMatch = normalizedNums.match(/(\d+)\s+(?:units?\s+of\s+|pcs?\s+of\s+)?([a-zA-Z0-9\s\-"]+?)(\s+(?:within|by|in|before|for|to|from|due|,|$))/i);
  let quantity = 10;
  let productQuery = '';

  if (qtyMatch) {
    quantity = parseInt(qtyMatch[1], 10);
    productQuery = qtyMatch[2].trim();
  } else {
    const anyNum = normalizedNums.match(/\b(\d+)\b/);
    if (anyNum) quantity = parseInt(anyNum[1], 10);
  }

  let matchedProduct = knownProducts.find((p) => {
    const lower = clean.toLowerCase();
    if (lower.includes(p.name.toLowerCase())) return true;
    return (p.aliases || []).some((a) => lower.includes(a.toLowerCase()));
  });

  if (!matchedProduct && productQuery) {
    matchedProduct = findBestMatch(productQuery, knownProducts, (p) => [p.name, ...(p.aliases || [])]);
  }
  if (!matchedProduct) {
    matchedProduct = findBestMatch(clean, knownProducts, (p) => [p.name, ...(p.aliases || [])]);
  }

  let matchedCustomer = knownCustomers.find((c) => clean.toLowerCase().includes(c.name.toLowerCase()));
  if (!matchedCustomer) {
    matchedCustomer = findBestMatch(
      clean.match(/(?:for|to|from)\s+([A-Z][A-Za-z0-9\s&.,'-]+)/)?.[1] ||
        clean.match(/^([A-Z][A-Za-z0-9\s&.,'-]+?)\s+(?:requires|needs|ordered|wants|requests)/i)?.[1] ||
        '',
      knownCustomers,
      (c) => [c.name]
    );
  }
  let customerName = matchedCustomer?.name || '';

  if (!customerName) {
    const custMatch =
      clean.match(/^([A-Z][A-Za-z0-9\s&.,'-]+?)\s+(?:requires|needs|ordered|wants|requests)/i) ||
      clean.match(/(?:for|to)\s+([A-Z][A-Za-z0-9\s&.,'-]+?)(?:\s+(?:within|in|by|before|due|,|$))/i);
    customerName = custMatch ? custMatch[1].trim() : '';
  }

  const daysMatch = normalizedNums.match(/(?:within|in|due\s+in)\s+(\d+)\s*(?:days?|d\b)/i);
  const weeksMatch = normalizedNums.match(/(?:within|in|due\s+in)\s+(\d+)\s*weeks?/i);
  const isoDateMatch = normalizedNums.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  let daysUntilDue = 10;
  if (daysMatch) daysUntilDue = parseInt(daysMatch[1], 10);
  else if (weeksMatch) daysUntilDue = parseInt(weeksMatch[1], 10) * 7;
  else if (/\btomorrow\b/i.test(clean)) daysUntilDue = 1;
  else if (isoDateMatch) {
    const diff = Math.ceil((new Date(isoDateMatch[1]).getTime() - Date.now()) / 86400000);
    if (Number.isFinite(diff) && diff >= 1) daysUntilDue = Math.min(365, diff);
  }

  const priority = normalizePriority('', clean);

  return {
    customerName: customerName || knownCustomers[0]?.name || 'Enterprise Client',
    productQuery: matchedProduct?.name || productQuery || knownProducts[0]?.name || 'Laptop',
    quantity: Math.max(1, quantity),
    daysUntilDue: Math.min(365, Math.max(1, daysUntilDue)),
    priority,
    matchedCustomerId: matchedCustomer?._id || null,
    matchedProductId: matchedProduct?._id || null,
    sourceType: 'NL_FALLBACK',
  };
}

/**
 * Parses a plain-English order via Groq or Gemini API with Zod validation and rule-based fallback.
 */
export async function parseNaturalLanguageOrder(prompt, knownCustomers = [], knownProducts = []) {
  try {
    const client = await getActiveLlmClient();
    if (!client) {
      return fallbackParseNaturalLanguageOrder(prompt, knownCustomers, knownProducts);
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const customerList = knownCustomers.map((c) => c.name).join(', ');
    const productList = knownProducts.map((p) => `${p.name} (aliases: ${(p.aliases || []).join(', ')})`).join('; ');

    const systemInstruction = [
      'Extract enterprise order details into a single valid JSON object only (no markdown fences or extra text).',
      `Today's date: ${todayIso}`,
      `Known customers: ${customerList}`,
      `Known products: ${productList}`,
      'Rules:',
      '- customerName: Use the closest matching name from Known customers, or the exact company name mentioned in the prompt, or null if no customer is mentioned.',
      '- productQuery: Use the exact matching name from Known products when it matches (via name or aliases), otherwise the requested product text.',
      '- quantity: Positive integer (strip commas like "1,200" -> 1200).',
      '- daysUntilDue: Positive integer >= 1. If a specific date is given, compute integer days from Today\'s date; "tomorrow" = 1; if omitted, use 10.',
      '- dueDate: Optional "YYYY-MM-DD" string if explicitly mentioned in the prompt, otherwise null.',
      '- priority: Strictly one of "LOW", "MEDIUM", "HIGH", "CRITICAL" ("urgent"/"asap" -> "HIGH" or "CRITICAL", default "MEDIUM").',
      'Schema: {"customerName": string|null, "productQuery": string, "quantity": integer, "daysUntilDue": integer, "dueDate": string|null, "priority": "LOW"|"MEDIUM"|"HIGH"|"CRITICAL"}',
    ].join('\n');

    const response = await client.invoke(
      [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: prompt },
      ],
      { jsonMode: true }
    );

    const rawText = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('LLM output did not contain JSON');

    const candidate = JSON.parse(jsonMatch[0]);
    const validated = ParsedOrderSchema.parse(candidate);

    let daysUntilDue = validated.daysUntilDue ?? 0;
    if (validated.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(validated.dueDate)) {
      const diff = Math.round((new Date(validated.dueDate).getTime() - new Date(todayIso).getTime()) / 86400000);
      if (diff >= 1 && diff <= 365) daysUntilDue = diff;
    }
    if (!daysUntilDue || daysUntilDue < 1) {
      daysUntilDue = /\btomorrow\b/i.test(prompt) ? 1 : 10;
    }
    daysUntilDue = Math.min(365, Math.max(1, daysUntilDue));

    const matchedCustomer = findBestMatch(validated.customerName, knownCustomers, (c) => [c.name]);
    const matchedProduct =
      findBestMatch(validated.productQuery, knownProducts, (p) => [p.name, ...(p.aliases || [])]) ||
      findBestMatch(prompt, knownProducts, (p) => [p.name, ...(p.aliases || [])]);

    return {
      customerName: matchedCustomer?.name || validated.customerName || '',
      productQuery: matchedProduct?.name || validated.productQuery,
      quantity: validated.quantity,
      daysUntilDue,
      priority: normalizePriority(validated.priority, prompt),
      matchedCustomerId: matchedCustomer?._id || null,
      matchedProductId: matchedProduct?._id || null,
      sourceType: client.nlSource,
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
    const client = await getActiveLlmClient();
    if (!client) return { explanation: deterministicExplanation, provider: 'RULE_FALLBACK' };

    const allPrices = [selectedVendor.unitPrice, ...alternatives.map((a) => a.unitPrice)];
    const isLowestPrice = selectedVendor.unitPrice <= Math.min(...allPrices);
    const concisePayload = {
      materialName,
      shortageQty,
      selectedVendor: {
        name: selectedVendor.supplierName,
        weightedScore: selectedVendor.weightedScore,
        unitPriceINR: selectedVendor.unitPrice,
        isLowestPriceAmongCandidates: isLowestPrice,
        leadDays: selectedVendor.leadDays,
        rating: selectedVendor.rating,
        onTimePct: Math.round((selectedVendor.onTimeRate || 0) * 100),
        delayRiskPct: selectedVendor.delayRisk?.delayRiskPct,
        landedCostINR: selectedVendor.landedCost,
        meetsDeadline: selectedVendor.meetsDeadline,
      },
      nextBest: alternatives[0]
        ? {
            name: alternatives[0].supplierName,
            weightedScore: alternatives[0].weightedScore,
            unitPriceINR: alternatives[0].unitPrice,
            leadDays: alternatives[0].leadDays,
            meetsDeadline: alternatives[0].meetsDeadline,
          }
        : null,
    };

    const res = await client.invoke([
      {
        role: 'system',
        content:
          'You are an enterprise procurement advisor. Explain in 2 concise plain-text sentences why selectedVendor was chosen using ONLY exact supplied figures in INR (₹) and percentages (%). Never claim lowest unit price unless isLowestPriceAmongCandidates is true.',
      },
      {
        role: 'user',
        content: JSON.stringify(concisePayload),
      },
    ]);
    const text = String(res.content || '').trim();
    if (text.length < 20 || text.length > 600) {
      return { explanation: deterministicExplanation, provider: 'RULE_FALLBACK' };
    }
    return { explanation: text, provider: client.provider };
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
    const client = await getActiveLlmClient();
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
    return { summary: text, provider: client.provider };
  } catch {
    return { summary: deterministicSummary, provider: 'RULE_FALLBACK' };
  }
}

/**
 * Generates executive dashboard insights from live KPIs.
 */
export async function generateBusinessInsights(kpis) {
  const cacheKey = `${kpis.totalOrders}|${kpis.openOrders}|${kpis.pendingApprovals}|${kpis.lowStockAlerts}|${kpis.flaggedTransactions}|${kpis.delayedOrders}|${kpis.atRiskOrders}`;
  const cached = env.nodeEnv !== 'test' ? insightsCache.get(cacheKey) : null;
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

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
    const client = await getActiveLlmClient();
    if (!client) return { insights: fallback, provider: 'RULE_FALLBACK' };

    const res = await client.invoke([
      {
        role: 'system',
        content:
          'Provide 3 short plain-text bulleted executive insights based strictly on the provided enterprise KPIs. All monetary values (inventoryValue, outstandingPayments) are in Indian Rupees (₹) — always use ₹ and Indian/standard formatting, NEVER convert to USD ($). Do not use markdown bold asterisks (**).',
      },
      { role: 'user', content: JSON.stringify({ currency: 'INR (₹)', ...kpis }) },
    ]);
    const text = String(res.content || '').replace(/\*\*/g, '').trim();
    if (text.length < 20 || text.length > 1200) {
      return { insights: fallback, provider: 'RULE_FALLBACK' };
    }
    const result = { insights: text, provider: client.provider };
    if (env.nodeEnv !== 'test') {
      if (insightsCache.size > 50) insightsCache.clear();
      insightsCache.set(cacheKey, { value: result, expiresAt: Date.now() + 60000 });
    }
    return result;
  } catch {
    return { insights: fallback, provider: 'RULE_FALLBACK' };
  }
}
