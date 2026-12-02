import { SupplierQuotation, PurchaseOrder, Department } from '../models/index.js';
import { predictVendorDelayRisk } from '../services/statisticsService.js';
import { explainVendorSelection } from '../services/llmService.js';
import { startAgentExecution, completeAgentExecution, failAgentExecution, logAgentActivity } from '../services/auditService.js';

/**
 * Pure JS weighted supplier scoring & deadline ranking algorithm.
 * Score = 0.40 * normPriceScore + 0.35 * normLeadScore + 0.25 * normRatingScore
 * Vendors that miss the deadline rank LAST.
 */
export function rankSupplierQuotes({ quotes = [], shortageQty, dueDate, productionDays = 3, excludedSupplierIds = [] }) {
  const excludedSet = new Set(excludedSupplierIds.map((id) => String(id)));
  const eligibleQuotes = quotes.filter((q) => q.supplier && !excludedSet.has(String(q.supplier._id || q.supplier)));

  if (!eligibleQuotes.length) {
    return [];
  }

  const prices = eligibleQuotes.map((q) => Number(q.unitPrice));
  const leads = eligibleQuotes.map((q) => Number(q.leadDays));
  const ratings = eligibleQuotes.map((q) => Number(q.supplier.rating || 3.5));

  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const minLead = Math.min(...leads);
  const maxLead = Math.max(...leads);
  const minRating = Math.min(...ratings);
  const maxRating = Math.max(...ratings);

  const now = Date.now();
  const dueMs = new Date(dueDate).getTime();

  const scored = eligibleQuotes.map((q) => {
    const normPriceScore = maxPrice === minPrice ? 1 : (maxPrice - q.unitPrice) / (maxPrice - minPrice);
    const normLeadScore = maxLead === minLead ? 1 : (maxLead - q.leadDays) / (maxLead - minLead);
    const normRatingScore = maxRating === minRating ? 1 : (q.supplier.rating - minRating) / (maxRating - minRating);

    const weightedScore = Number((0.40 * normPriceScore + 0.35 * normLeadScore + 0.25 * normRatingScore).toFixed(4));

    const expectedEta = new Date(now + q.leadDays * 86400000);
    const projectedFinishMs = expectedEta.getTime() + productionDays * 86400000;
    const meetsDeadline = projectedFinishMs <= dueMs;

    const orderQty = Math.max(shortageQty, q.moq || 1);
    const baseCost = q.unitPrice * orderQty;
    const estimatedFreight = (q.supplier.distanceKm || 100) * 18;
    const taxAmount = baseCost * ((q.taxRatePct || 18) / 100);
    const landedCost = Number((baseCost + estimatedFreight + taxAmount).toFixed(2));

    const onTimeRate = q.supplier.pastOrdersTotal
      ? Number((q.supplier.pastOrdersOnTime / q.supplier.pastOrdersTotal).toFixed(3))
      : 0.9;

    const delayRisk = predictVendorDelayRisk({
      quotedLeadDays: q.leadDays,
      leadTimeHistoryDays: q.supplier.leadTimeHistoryDays || [],
      distanceKm: q.supplier.distanceKm,
      rating: q.supplier.rating,
      onTimeRate,
    });

    return {
      quoteId: q.quoteId,
      supplierId: String(q.supplier._id),
      supplierCode: q.supplier.supplierCode,
      supplierName: q.supplier.name,
      city: q.supplier.city,
      distanceKm: q.supplier.distanceKm,
      unitPrice: q.unitPrice,
      leadDays: q.leadDays,
      moq: q.moq,
      orderQty,
      rating: q.supplier.rating,
      onTimeRate,
      weightedScore,
      meetsDeadline,
      expectedEta,
      landedCost,
      delayRisk,
    };
  });

  // Rule: vendors that miss the deadline rank last; otherwise highest weighted score first
  scored.sort((a, b) => {
    if (a.meetsDeadline !== b.meetsDeadline) return a.meetsDeadline ? -1 : 1;
    return b.weightedScore - a.weightedScore;
  });

  return scored;
}

export async function runProcurementAgent({ order, product, shortages = [], session = null }) {
  const execution = await startAgentExecution({
    order,
    orderIdCode: order.orderId,
    agentName: 'PROCUREMENT',
    currentActivity: `Comparing supplier quotations for ${shortages.length} material shortage(s)`,
    inputSummary: { shortageCount: shortages.length },
  });

  try {
    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'PROCUREMENT',
      action: 'SUPPLIER_COMPARISON_STARTED',
      level: 'INFO',
      detail: `Evaluating supplier quotations for ${shortages.length} shortage material(s).`,
    });

    if (!shortages.length) {
      await completeAgentExecution(execution, {
        currentActivity: 'No procurement needed — all inventory available',
        outputSummary: { purchaseOrders: [], totalProcurementAmount: 0 },
      });
      await logAgentActivity({
        order,
        orderIdCode: order.orderId,
        executionId: execution.executionId,
        agentName: 'PROCUREMENT',
        action: 'NO_PROCUREMENT_REQUIRED',
        level: 'SUCCESS',
        detail: 'Zero shortages detected; no draft Purchase Orders generated.',
        durationMs: execution.durationMs,
      });
      return { execution, purchaseOrders: [], supplierRankings: [] };
    }

    const procDept = await Department.findOne({ code: 'PROC' }).session(session);
    const purchaseOrders = [];
    const supplierRankings = [];

    for (let idx = 0; idx < shortages.length; idx++) {
      const s = shortages[idx];
      const quotes = await SupplierQuotation.find({ material: s.material._id })
        .populate('supplier')
        .session(session);

      const ranked = rankSupplierQuotes({
        quotes,
        shortageQty: s.shortageQty,
        dueDate: order.dueDate,
        productionDays: product.productionDays || 3,
      });

      if (!ranked.length) {
        throw new Error(`No supplier quotations found for material ${s.materialId}`);
      }

      const best = ranked[0];
      const { explanation, provider } = await explainVendorSelection({
        materialName: s.materialName,
        shortageQty: s.shortageQty,
        selectedVendor: best,
        alternatives: ranked.slice(1),
      });

      const poNumber = `PO-${Date.now().toString().slice(-6)}-${idx + 1}`;
      const po = await PurchaseOrder.create(
        [
          {
            poNumber,
            order: order._id,
            material: s.material._id,
            supplier: best.supplierId,
            department: procDept?._id || null,
            quantity: best.orderQty,
            unitPrice: best.unitPrice,
            baselineUnitPrice: s.material.unitCost,
            totalAmount: Number((best.orderQty * best.unitPrice).toFixed(2)),
            landedCost: best.landedCost,
            leadDays: best.leadDays,
            expectedEta: best.expectedEta,
            weightedScore: best.weightedScore,
            meetsDeadline: best.meetsDeadline,
            status: 'PENDING_APPROVAL',
            reason: `Weighted score ${best.weightedScore} (${best.meetsDeadline ? 'meets deadline' : 'deadline conflict — fastest available'})`,
            llmExplanation: `${explanation} [${provider}]`,
            rankedAlternatives: ranked,
          },
        ],
        { session }
      );

      purchaseOrders.push(po[0]);
      supplierRankings.push({
        materialId: s.materialId,
        materialName: s.materialName,
        selected: best,
        candidates: ranked,
      });
    }

    const totalProcurementAmount = purchaseOrders.reduce((acc, p) => acc + p.totalAmount, 0);

    await completeAgentExecution(execution, {
      currentActivity: `Drafted ${purchaseOrders.length} PO(s) totaling ₹${totalProcurementAmount.toLocaleString('en-IN')}`,
      outputSummary: {
        poCount: purchaseOrders.length,
        totalProcurementAmount,
        poNumbers: purchaseOrders.map((p) => p.poNumber),
      },
    });

    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'PROCUREMENT',
      action: 'VENDOR_RECOMMENDED',
      level: 'SUCCESS',
      detail: `Recommended vendors and created ${purchaseOrders.length} draft PO(s): ${purchaseOrders.map((p) => p.poNumber).join(', ')}.`,
      durationMs: execution.durationMs,
    });

    return { execution, purchaseOrders, supplierRankings };
  } catch (err) {
    await failAgentExecution(execution, err);
    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'PROCUREMENT',
      action: 'PROCUREMENT_ERROR',
      level: 'ERROR',
      detail: err.message,
    });
    throw err;
  }
}

/**
 * Proposes the next-best vendor after a PO is rejected.
 */
export async function proposeNextBestVendorForPO(poId) {
  const po = await PurchaseOrder.findById(poId).populate('order material supplier');
  if (!po) throw new Error('Purchase order not found');

  const excluded = [...(po.rejectedSuppliers || []), po.supplier._id];
  const quotes = await SupplierQuotation.find({ material: po.material._id }).populate('supplier');
  const ranked = rankSupplierQuotes({
    quotes,
    shortageQty: po.quantity,
    dueDate: po.order.dueDate,
    productionDays: 3,
    excludedSupplierIds: excluded,
  });

  if (!ranked.length) {
    return { available: false, message: 'No remaining alternative vendors available.' };
  }

  const nextBest = ranked[0];
  const { explanation } = await explainVendorSelection({
    materialName: po.material.name,
    shortageQty: po.quantity,
    selectedVendor: nextBest,
    alternatives: ranked.slice(1),
  });

  return {
    available: true,
    nextBest,
    allRemaining: ranked,
    explanation,
  };
}
