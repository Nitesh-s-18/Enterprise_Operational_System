import {
  Order,
  Inventory,
  PurchaseOrder,
  Payment,
  FinancialTransaction,
  Approval,
  AgentExecution,
  AgentActivityLog,
  Supplier,
  Department,
  ProductionTask,
} from '../models/index.js';
import { assignAbcClassifications } from '../agents/inventoryAgent.js';
import { evaluateAnomalyPrecisionRecall, forecastDemand } from '../services/statisticsService.js';
import { generateBusinessInsights } from '../services/llmService.js';

export async function getDashboardSummary(req, res, next) {
  try {
    const [
      orders,
      inventoryRaw,
      pos,
      payments,
      transactions,
      approvals,
      executions,
      logs,
      suppliers,
      departments,
      tasks,
    ] = await Promise.all([
      Order.find({}).sort({ createdAt: -1 }).lean(),
      Inventory.find({}).lean(),
      PurchaseOrder.find({}).lean(),
      Payment.find({}).lean(),
      FinancialTransaction.find({}).lean(),
      Approval.find({}).lean(),
      AgentExecution.find({}).sort({ startedAt: -1 }).limit(30).lean(),
      AgentActivityLog.find({}).sort({ timestamp: -1 }).limit(15).lean(),
      Supplier.find({}).lean(),
      Department.find({}).lean(),
      ProductionTask.find({}).lean(),
    ]);

    const totalOrders = orders.length;
    const completedOrders = orders.filter((o) => o.status === 'Completed').length;
    const openOrders = orders.filter((o) => !['Completed', 'Cancelled'].includes(o.status)).length;
    const pendingApprovals = approvals.filter((a) => a.status === 'PENDING').length;
    const atRiskOrders = orders.filter((o) => o.operationsStatus === 'AT_RISK' && o.status !== 'Completed').length;
    const delayedOrders = orders.filter((o) => o.operationsStatus === 'DELAYED' && o.status !== 'Completed').length;

    const enrichedInventory = assignAbcClassifications(inventoryRaw);
    const inventoryValue = Number(
      enrichedInventory.reduce((acc, item) => acc + item.metrics.stockValue, 0).toFixed(2)
    );
    const lowStockAlerts = enrichedInventory.filter((item) => item.metrics.belowReorderLevel).length;

    const outstandingPayments = Number(
      payments
        .filter((p) => ['UNPAID', 'SCHEDULED', 'OVERDUE', 'ON_HOLD'].includes(p.status))
        .reduce((acc, p) => acc + Number(p.amount || 0), 0)
        .toFixed(2)
    );
    const flaggedTransactions = transactions.filter((t) => t.isFlagged).length;

    const agentNames = ['ORCHESTRATOR', 'INVENTORY', 'PROCUREMENT', 'TRANSPORT', 'FINANCE', 'OPERATIONS'];
    const activeAiAgents = agentNames.length;

    // Chart 1: Order distribution by status
    const statusCounts = {};
    for (const o of orders) {
      statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
    }
    const orderDistribution = Object.entries(statusCounts).map(([status, count]) => ({ status, count }));

    // Chart 2: Inventory status (onHand vs available vs reorderLevel)
    const inventoryChart = enrichedInventory.map((item) => ({
      materialId: item.materialId,
      name: item.name.split(' ').slice(0, 2).join(' '),
      onHand: item.onHandStock,
      available: item.metrics.available,
      reorderLevel: item.reorderLevel,
    }));

    // Chart 3: Procurement expenditure by supplier & PO value by risk tier
    const suppliersById = new Map(suppliers.map((s) => [String(s._id), s]));
    const spendBySupplierMap = {};
    for (const po of pos) {
      const sObj = suppliersById.get(String(po.supplier));
      const sName = sObj?.name || 'Supplier';
      spendBySupplierMap[sName] = (spendBySupplierMap[sName] || 0) + Number(po.totalAmount || 0);
    }
    const procurementExpenditure = Object.entries(spendBySupplierMap).map(([supplier, amount]) => ({
      supplier: supplier.split(' ').slice(0, 2).join(' '),
      amount,
    }));

    const riskTierMap = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
    for (const a of approvals) {
      riskTierMap[a.riskLevel] = (riskTierMap[a.riskLevel] || 0) + Number(a.amount || 0);
    }
    const poByRiskTier = Object.entries(riskTierMap).map(([riskLevel, amount]) => ({ riskLevel, amount }));

    // Chart 4: Financial performance (Department budget vs spent)
    const financialPerformance = departments.map((d) => ({
      department: d.code,
      budget: d.annualBudget,
      spent: d.spentToDate,
    }));

    // Chart 5: Production progress
    const productionProgress = tasks.slice(0, 8).map((t) => ({
      taskId: t.taskId,
      stage: t.stageName.slice(0, 20),
      progress: t.progressPct,
      status: t.status,
    }));

    // Chart 6: Agent activity count
    const agentActivityMap = {};
    for (const name of agentNames) agentActivityMap[name] = { agent: name, completed: 0, failed: 0, avgMs: 0 };
    const durationsByAgent = {};
    for (const ex of executions) {
      if (!agentActivityMap[ex.agentName]) continue;
      if (ex.status === 'COMPLETED') agentActivityMap[ex.agentName].completed++;
      if (ex.status === 'FAILED') agentActivityMap[ex.agentName].failed++;
      durationsByAgent[ex.agentName] = durationsByAgent[ex.agentName] || [];
      durationsByAgent[ex.agentName].push(ex.durationMs || 0);
    }
    const agentActivity = Object.values(agentActivityMap).map((row) => {
      const list = durationsByAgent[row.agent] || [];
      row.avgMs = list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : 0;
      return row;
    });

    const vendorPerformance = suppliers.map((s) => ({
      name: s.name.split(' ').slice(0, 2).join(' '),
      rating: s.rating,
      onTimeRatePct: Math.round(((s.pastOrdersOnTime || 0) / Math.max(1, s.pastOrdersTotal || 1)) * 100),
    }));

    const kpis = {
      totalOrders,
      openOrders,
      completedOrders,
      pendingApprovals,
      atRiskOrders,
      delayedOrders,
      inventoryValue,
      lowStockAlerts,
      outstandingPayments,
      flaggedTransactions,
      activeAiAgents,
    };

    const { insights, provider } = await generateBusinessInsights(kpis);

    res.json({
      kpis,
      charts: {
        orderDistribution,
        inventoryChart,
        procurementExpenditure,
        poByRiskTier,
        financialPerformance,
        productionProgress,
        agentActivity,
        vendorPerformance,
      },
      recentLogs: logs,
      insights: { text: insights, provider },
    });
  } catch (err) {
    next(err);
  }
}

export async function getAnalyticsReport(req, res, next) {
  try {
    const [transactions, approvals, executions, inventoryRaw, orders] = await Promise.all([
      FinancialTransaction.find({}).lean(),
      Approval.find({}).lean(),
      AgentExecution.find({}).lean(),
      Inventory.find({}).lean(),
      Order.find({}).lean(),
    ]);

    const anomalyRecords = transactions.map((t) => ({
      predicted: Boolean(t.isFlagged),
      actual: Boolean(t.groundTruthAnomaly),
    }));
    const anomalyMetrics = evaluateAnomalyPrecisionRecall(anomalyRecords);

    const autoApprovedCount = approvals.filter((a) => a.status === 'AUTO_APPROVED').length;
    const escalatedCount = approvals.filter((a) => a.requiredRole === 'MANAGER' || a.requiredRole === 'DIRECTOR').length;
    const totalApprovals = approvals.length || 1;

    const avgExecutionMs = executions.length
      ? Math.round(executions.reduce((acc, e) => acc + (e.durationMs || 0), 0) / executions.length)
      : 0;

    const demandForecasts = inventoryRaw.map((item) => ({
      materialId: item.materialId,
      name: item.name,
      history: item.monthlyConsumptionHistory || [],
      ...forecastDemand(item.monthlyConsumptionHistory || []),
    }));

    const completedOrOnTrack = orders.filter((o) => o.operationsStatus === 'ON_TRACK' || o.status === 'Completed').length;
    const otifRatePct = orders.length ? Number(((completedOrOnTrack / orders.length) * 100).toFixed(1)) : 100;

    res.json({
      anomalyEvaluation: anomalyMetrics,
      approvalDistribution: {
        autoApprovedCount,
        escalatedCount,
        autoApprovedPct: Number(((autoApprovedCount / totalApprovals) * 100).toFixed(1)),
        escalatedPct: Number(((escalatedCount / totalApprovals) * 100).toFixed(1)),
      },
      performance: {
        avgAgentResponseMs: avgExecutionMs,
        totalAgentRuns: executions.length,
        otifRatePct,
      },
      demandForecasts,
    });
  } catch (err) {
    next(err);
  }
}
