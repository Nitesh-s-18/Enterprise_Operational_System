import { BillOfMaterials, Inventory } from '../models/index.js';
import { forecastDemand, computeZScore } from '../services/statisticsService.js';
import { startAgentExecution, completeAgentExecution, failAgentExecution, logAgentActivity, createNotification } from '../services/auditService.js';

export function computeInventoryMetrics(item, safetyStockZ = 1.65, totalConsumptionAcrossAll = 1) {
  const onHand = Number(item.onHandStock || 0);
  const reserved = Number(item.reservedStock || 0);
  const available = Math.max(0, onHand - reserved);
  const unitCost = Number(item.unitCost || 0);
  const stockValue = Number((onHand * unitCost).toFixed(2));
  const dailyUsage = Number(item.dailyUsageAvg || 0);
  const leadTime = Number(item.leadTimeDays || 1);
  const demandVar = Number(item.demandVariability || 0);
  const incomingPo = Number(item.incomingPoQty || 0);

  const projectedStock = Number((available + incomingPo - dailyUsage * leadTime).toFixed(2));
  const daysOfCover = dailyUsage > 0 ? Number((available / dailyUsage).toFixed(1)) : 999;
  const safetyStock = Math.ceil(safetyStockZ * demandVar * Math.sqrt(leadTime));
  const reorderPoint = Math.ceil(dailyUsage * leadTime + safetyStock);

  const annualDemand = dailyUsage * 365;
  const orderCost = Number(item.orderCost || 1000);
  const holdingCost = Math.max(1, Number(item.holdingCost || 20));
  const eoq = annualDemand > 0 ? Math.ceil(Math.sqrt((2 * annualDemand * orderCost) / holdingCost)) : 0;

  const belowReorderLevel = available <= Number(item.reorderLevel || 0);
  const belowReorderPoint = available <= reorderPoint;

  const forecast = forecastDemand(item.monthlyConsumptionHistory || []);

  // Flag unusual stock change via z-score
  const changes = item.recentStockChanges || [];
  let unusualStockChange = false;
  let stockChangeZ = 0;
  if (changes.length >= 3) {
    const latest = changes[changes.length - 1];
    const baseline = changes.slice(0, -1);
    stockChangeZ = computeZScore(latest, baseline);
    unusualStockChange = Math.abs(stockChangeZ) >= 2.0;
  }

  const consumptionValue = annualDemand * unitCost;
  const consumptionShare = totalConsumptionAcrossAll > 0 ? consumptionValue / totalConsumptionAcrossAll : 0;

  return {
    available,
    stockValue,
    projectedStock,
    daysOfCover,
    safetyStock,
    reorderPoint,
    eoq,
    belowReorderLevel,
    belowReorderPoint,
    forecast,
    unusualStockChange,
    stockChangeZ,
    consumptionValue,
    consumptionShare,
  };
}

export function assignAbcClassifications(items = [], safetyStockZ = 1.65) {
  const consumptionValues = items.map((it) => Number(it.dailyUsageAvg || 0) * 365 * Number(it.unitCost || 0));
  const totalConsumption = consumptionValues.reduce((a, b) => a + b, 0) || 1;

  const enriched = items.map((it) => {
    const plain = it.toObject ? it.toObject() : { ...it };
    const metrics = computeInventoryMetrics(plain, safetyStockZ, totalConsumption);
    return { ...plain, metrics };
  });

  // Sort descending by annual consumption value for cumulative ABC assignment
  const sorted = [...enriched].sort((a, b) => b.metrics.consumptionValue - a.metrics.consumptionValue);
  let cumulative = 0;
  const classMap = new Map();
  for (const entry of sorted) {
    cumulative += entry.metrics.consumptionValue / totalConsumption;
    const abcClass = cumulative <= 0.8 ? 'A' : cumulative <= 0.95 ? 'B' : 'C';
    classMap.set(String(entry._id || entry.materialId), abcClass);
  }

  return enriched.map((entry) => ({
    ...entry,
    metrics: {
      ...entry.metrics,
      abcClass: classMap.get(String(entry._id || entry.materialId)) || 'C',
    },
  }));
}

export async function runInventoryAgent({ order, product, safetyStockZ = 1.65, session = null }) {
  const execution = await startAgentExecution({
    order,
    orderIdCode: order.orderId,
    agentName: 'INVENTORY',
    currentActivity: `Analyzing BOM and reserving free stock for ${order.orderId}`,
    inputSummary: { productId: product._id, quantity: order.quantity },
  });

  try {
    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'INVENTORY',
      action: 'STOCK_ANALYSIS_STARTED',
      level: 'INFO',
      detail: `Started BOM explosion and free-stock check for ${order.quantity}x ${product.name}.`,
    });

    const bom = await BillOfMaterials.findOne({ product: product._id })
      .populate('items.material')
      .session(session);

    if (!bom || !bom.items.length) {
      throw new Error(`No Bill of Materials configured for product ${product.name}`);
    }

    const shortages = [];
    const lowStockAlerts = [];
    const bomSnapshot = [];
    let allMaterialsAvailable = true;

    for (const bomItem of bom.items) {
      const material = await Inventory.findById(bomItem.material._id || bomItem.material).session(session);
      if (!material) {
        throw new Error(`Referenced BOM material ${bomItem.materialCode} not found`);
      }

      const available = Math.max(0, material.onHandStock - material.reservedStock);
      const required = Math.ceil(bomItem.quantityPerUnit * order.quantity);
      const shortage = Math.max(required - available, 0);
      const toReserve = Math.min(available, required);

      if (toReserve > 0) {
        material.reservedStock += toReserve;
        await material.save({ session });
      }

      const postAvailable = Math.max(0, material.onHandStock - material.reservedStock);
      const metrics = computeInventoryMetrics(material, safetyStockZ);

      if (shortage > 0) {
        allMaterialsAvailable = false;
        const suggestedReplenishment = Math.max(shortage, metrics.eoq || shortage);
        shortages.push({
          material,
          materialId: material.materialId,
          materialName: material.name,
          requiredQty: required,
          availableBefore: available,
          reservedQty: toReserve,
          shortageQty: shortage,
          suggestedReplenishment,
          weightKg: Number((shortage * material.weightKg).toFixed(2)),
        });
      }

      if (postAvailable <= material.reorderLevel) {
        lowStockAlerts.push({
          materialId: material.materialId,
          materialName: material.name,
          availableAfter: postAvailable,
          reorderLevel: material.reorderLevel,
          reorderPoint: metrics.reorderPoint,
          daysOfCover: metrics.daysOfCover,
        });
      }

      bomSnapshot.push({
        material: material._id,
        materialId: material.materialId,
        materialName: material.name,
        requiredQty: required,
        reservedQty: toReserve,
        shortageQty: shortage,
      });
    }

    // Available-to-promise check
    const daysUntilDue = Math.ceil((new Date(order.dueDate).getTime() - Date.now()) / 86400000);
    const availableToPromise = allMaterialsAvailable && daysUntilDue >= product.productionDays;

    order.bomSnapshot = bomSnapshot;
    await order.save({ session });

    if (lowStockAlerts.length > 0) {
      await createNotification({
        title: `Low Stock Alert (${lowStockAlerts.length} item${lowStockAlerts.length > 1 ? 's' : ''})`,
        message: `${lowStockAlerts.map((a) => `${a.materialId}: ${a.availableAfter} left`).join(', ')} triggered by ${order.orderId}.`,
        type: 'ALERT',
        targetRole: 'ALL',
        orderIdCode: order.orderId,
        link: '/inventory',
      });
    }

    const summary = {
      bomItemsCount: bomSnapshot.length,
      shortageCount: shortages.length,
      shortages: shortages.map((s) => ({
        materialId: s.materialId,
        materialName: s.materialName,
        requiredQty: s.requiredQty,
        reservedQty: s.reservedQty,
        shortageQty: s.shortageQty,
        suggestedReplenishment: s.suggestedReplenishment,
      })),
      lowStockAlerts,
      availableToPromise,
    };

    await completeAgentExecution(execution, {
      currentActivity: shortages.length
        ? `Identified ${shortages.length} material shortage(s)`
        : 'All BOM materials available & reserved',
      outputSummary: summary,
    });

    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'INVENTORY',
      action: shortages.length ? 'SHORTAGE_IDENTIFIED' : 'STOCK_RESERVED',
      level: shortages.length ? 'WARN' : 'SUCCESS',
      detail: shortages.length
        ? `Shortages identified: ${shortages.map((s) => `${s.shortageQty}x ${s.materialId}`).join(', ')}.`
        : `All ${bomSnapshot.length} BOM components reserved from free stock.`,
      durationMs: execution.durationMs,
    });

    return { execution, shortages, lowStockAlerts, bomSnapshot, availableToPromise };
  } catch (err) {
    await failAgentExecution(execution, err);
    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'INVENTORY',
      action: 'INVENTORY_ERROR',
      level: 'ERROR',
      detail: err.message,
    });
    throw err;
  }
}
