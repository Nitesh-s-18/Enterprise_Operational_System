import {
  forecastDemand,
  computeZScore,
  evaluateAnomalyPrecisionRecall,
  predictVendorDelayRisk,
} from '../services/statisticsService.js';
import { fallbackParseNaturalLanguageOrder } from '../services/llmService.js';
import { computeInventoryMetrics } from '../agents/inventoryAgent.js';
import { rankSupplierQuotes } from '../agents/procurementAgent.js';
import { selectCheapestVehicle } from '../agents/transportAgent.js';
import { evaluateScheduleStatus } from '../agents/operationsAgent.js';
import { determineApprovalTier } from '../orchestrator/agentOrchestrator.js';

describe('AgentOps Pure JS Business & Statistical Logic', () => {
  test('Inventory calculations: available, stock value, safety stock, reorder point, EOQ', () => {
    const metrics = computeInventoryMetrics(
      {
        onHandStock: 260,
        reservedStock: 120,
        reorderLevel: 180,
        unitCost: 420,
        leadTimeDays: 4,
        dailyUsageAvg: 35,
        demandVariability: 8,
        orderCost: 1800,
        holdingCost: 55,
        incomingPoQty: 100,
        monthlyConsumptionHistory: [880, 910, 950, 980, 1020, 1050],
      },
      1.65,
      1000000
    );

    expect(metrics.available).toBe(140);
    expect(metrics.stockValue).toBe(260 * 420);
    expect(metrics.daysOfCover).toBe(4);
    expect(metrics.belowReorderLevel).toBe(true);
    expect(metrics.safetyStock).toBe(Math.ceil(1.65 * 8 * Math.sqrt(4))); // 27
    expect(metrics.reorderPoint).toBe(35 * 4 + metrics.safetyStock);
    expect(metrics.eoq).toBeGreaterThan(0);
  });

  test('Demand forecast computes Moving Average, Exponential Smoothing, and MAPE', () => {
    const res = forecastDemand([100, 110, 120, 130, 140, 150], 3, 0.5);
    expect(res.movingAverageForecast).toBeCloseTo(140, 1);
    expect(res.exponentialSmoothingForecast).toBeGreaterThan(120);
    expect(res.mapeMovingAvg).toBeGreaterThanOrEqual(0);
    expect(res.mapeExpSmoothing).toBeGreaterThanOrEqual(0);
    expect(res.trend).toBe('GROWING');
  });

  test('Z-score & Precision/Recall anomaly evaluation', () => {
    const z = computeZScore(340, [132, 138, 140, 145, 152]);
    expect(z).toBeGreaterThan(2.0);

    const evalRes = evaluateAnomalyPrecisionRecall([
      { predicted: true, actual: true },
      { predicted: true, actual: true },
      { predicted: false, actual: false },
      { predicted: false, actual: true },
    ]);
    expect(evalRes.precision).toBe(1);
    expect(evalRes.recall).toBeCloseTo(0.667, 2);
  });

  test('Procurement weighted scoring ranks deadline-missing vendors last', () => {
    const dueDate = new Date(Date.now() + 8 * 86400000);
    const ranked = rankSupplierQuotes({
      quotes: [
        {
          quoteId: 'Q1',
          unitPrice: 120,
          leadDays: 10, // 10 + 3 = 13 > 8 -> misses deadline
          moq: 10,
          supplier: { _id: 'S1', supplierCode: 'SUP1', name: 'SlowCheap', city: 'Pune', distanceKm: 800, rating: 4.5, pastOrdersTotal: 10, pastOrdersOnTime: 8 },
        },
        {
          quoteId: 'Q2',
          unitPrice: 150,
          leadDays: 3, // 3 + 3 = 6 <= 8 -> meets deadline
          moq: 10,
          supplier: { _id: 'S2', supplierCode: 'SUP2', name: 'FastMid', city: 'Chennai', distanceKm: 300, rating: 4.8, pastOrdersTotal: 10, pastOrdersOnTime: 9 },
        },
      ],
      shortageQty: 50,
      dueDate,
      productionDays: 3,
    });

    expect(ranked[0].supplierCode).toBe('SUP2');
    expect(ranked[0].meetsDeadline).toBe(true);
    expect(ranked[1].supplierCode).toBe('SUP1');
    expect(ranked[1].meetsDeadline).toBe(false);
  });

  test('Logistic regression delay risk returns bounded probability', () => {
    const risk = predictVendorDelayRisk({
      quotedLeadDays: 4,
      leadTimeHistoryDays: [6, 7, 8, 5, 9],
      distanceKm: 800,
      rating: 3.2,
      onTimeRate: 0.55,
    });
    expect(risk.delayProbability).toBeGreaterThan(0.5);
    expect(risk.delayRiskTier).toBe('HIGH');
  });

  test('Transport Agent calculates trips, freight cost, and picks cheapest vehicle', () => {
    const choice = selectCheapestVehicle({
      vehicles: [
        { vehicleId: 'V1', capacityKg: 500, costPerKm: 20, availabilityStatus: 'AVAILABLE' }, // 2 trips * 100 * 20 = 4000
        { vehicleId: 'V2', capacityKg: 1000, costPerKm: 30, availabilityStatus: 'AVAILABLE' }, // 1 trip * 100 * 30 = 3000
      ],
      totalWeightKg: 800,
      distanceKm: 100,
    });
    expect(choice.vehicle.vehicleId).toBe('V2');
    expect(choice.trips).toBe(1);
    expect(choice.freightCost).toBe(3000);
  });

  test('Operations Agent classifies ON_TRACK, AT_RISK, and DELAYED by slack days', () => {
    const now = Date.now();
    const onTrack = evaluateScheduleStatus({
      latestEta: new Date(now + 2 * 86400000),
      productionDays: 3,
      dueDate: new Date(now + 8 * 86400000),
    });
    expect(onTrack.status).toBe('ON_TRACK');
    expect(onTrack.slackDays).toBeGreaterThanOrEqual(2);

    const delayed = evaluateScheduleStatus({
      latestEta: new Date(now + 5 * 86400000),
      productionDays: 4,
      dueDate: new Date(now + 7 * 86400000),
    });
    expect(delayed.status).toBe('DELAYED');
    expect(delayed.slackDays).toBeLessThan(0);
  });

  test('Orchestrator approval tier enforces thresholds & escalates on finance flags', () => {
    expect(determineApprovalTier({ amount: 15000, financeFlagged: false })).toEqual({
      riskLevel: 'LOW',
      requiredRole: 'AUTO',
    });
    expect(determineApprovalTier({ amount: 15000, financeFlagged: true })).toEqual({
      riskLevel: 'MEDIUM',
      requiredRole: 'MANAGER',
    });
    expect(determineApprovalTier({ amount: 35000, financeFlagged: false })).toEqual({
      riskLevel: 'MEDIUM',
      requiredRole: 'MANAGER',
    });
    expect(determineApprovalTier({ amount: 35000, financeFlagged: true })).toEqual({
      riskLevel: 'HIGH',
      requiredRole: 'DIRECTOR',
    });
    expect(determineApprovalTier({ amount: 75000, financeFlagged: true })).toEqual({
      riskLevel: 'CRITICAL',
      requiredRole: 'DIRECTOR',
    });
  });

  test('Fallback NL parser extracts customer, product, quantity, and deadline', () => {
    const parsed = fallbackParseNaturalLanguageOrder(
      'ABC Technologies requires 500 laptops within 12 days.',
      [{ _id: 'C1', name: 'ABC Technologies' }],
      [{ _id: 'P1', name: 'Enterprise Laptop Pro 15', aliases: ['laptop', 'laptops'] }]
    );
    expect(parsed.customerName).toBe('ABC Technologies');
    expect(parsed.productQuery).toBe('Enterprise Laptop Pro 15');
    expect(parsed.quantity).toBe(500);
    expect(parsed.daysUntilDue).toBe(12);
  });
});
