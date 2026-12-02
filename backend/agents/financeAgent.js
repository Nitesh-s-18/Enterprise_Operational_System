import {
  PurchaseOrder,
  Payment,
  FinancialTransaction,
  Department,
  SupplierQuotation,
  Setting,
} from '../models/index.js';
import { computeZScore } from '../services/statisticsService.js';
import {
  startAgentExecution,
  completeAgentExecution,
  failAgentExecution,
  logAgentActivity,
  createNotification,
} from '../services/auditService.js';

export async function runFinanceAgent({ order, purchaseOrders = [], shipments = [], session = null }) {
  const execution = await startAgentExecution({
    order,
    orderIdCode: order.orderId,
    agentName: 'FINANCE',
    currentActivity: `Validating POs, open exposure, and statistical anomalies for ${order.orderId}`,
    inputSummary: { poCount: purchaseOrders.length },
  });

  try {
    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'FINANCE',
      action: 'FINANCE_VALIDATION_STARTED',
      level: 'INFO',
      detail: `Running budget, open exposure, duplicate-PO, and z-score anomaly checks.`,
    });

    const settings = (await Setting.findOne({ key: 'GLOBAL' }).session(session)) || {
      openExposureCap: 500000,
      priceAnomalyPctThreshold: 15,
      zScoreThreshold: 2.0,
    };

    const unpaidPayments = await Payment.find({ status: { $in: ['UNPAID', 'SCHEDULED', 'OVERDUE', 'ON_HOLD'] } }).session(
      session
    );
    let openExposure = unpaidPayments.reduce((acc, p) => acc + Number(p.amount || 0), 0);

    const transactions = [];
    const payments = [];
    const flaggedItems = [];
    const poAnomaliesMap = new Map();

    for (let i = 0; i < purchaseOrders.length; i++) {
      const po = purchaseOrders[i];
      const reasons = [];

      // Rule 1: Price > 15% above baseline
      const baseline = Number(po.baselineUnitPrice || po.unitPrice);
      const pctAbove = baseline > 0 ? ((po.unitPrice - baseline) / baseline) * 100 : 0;
      if (pctAbove > settings.priceAnomalyPctThreshold) {
        reasons.push(
          `Unit price ₹${po.unitPrice} is ${pctAbove.toFixed(1)}% above baseline ₹${baseline} (>${settings.priceAnomalyPctThreshold}%)`
        );
      }

      // Statistical Z-score on price across historical quotations for this material
      const quotes = await SupplierQuotation.find({ material: po.material }).session(session);
      const quotePrices = quotes.map((q) => q.unitPrice);
      const zScore = computeZScore(po.unitPrice, quotePrices.length >= 2 ? quotePrices : [baseline]);
      if (Math.abs(zScore) > settings.zScoreThreshold) {
        reasons.push(`Statistical price Z-score ${zScore} exceeds threshold ±${settings.zScoreThreshold}`);
      }

      // Rule 2: Duplicate PO detection (same supplier + material + similar qty within 14 days, excluding self)
      const twoWeeksAgo = new Date(Date.now() - 14 * 86400000);
      const duplicateMatch = await PurchaseOrder.findOne({
        _id: { $ne: po._id },
        supplier: po.supplier,
        material: po.material,
        status: { $nin: ['REJECTED', 'CANCELLED'] },
        createdAt: { $gte: twoWeeksAgo },
        quantity: { $gte: Math.floor(po.quantity * 0.9), $lte: Math.ceil(po.quantity * 1.1) },
      }).session(session);

      if (duplicateMatch) {
        reasons.push(`Duplicate PO detected matching ${duplicateMatch.poNumber}`);
      }

      // Add-on Rule: Split POs used to avoid approval (same supplier in last 48h)
      const twoDaysAgo = new Date(Date.now() - 48 * 3600000);
      const recentSupplierPos = await PurchaseOrder.find({
        _id: { $ne: po._id },
        supplier: po.supplier,
        status: { $nin: ['REJECTED', 'CANCELLED'] },
        createdAt: { $gte: twoDaysAgo },
      }).session(session);
      const combinedRecent = recentSupplierPos.reduce((acc, p) => acc + p.totalAmount, 0) + po.totalAmount;
      if (recentSupplierPos.length > 0 && po.totalAmount < 20000 && combinedRecent >= 20000) {
        reasons.push(`Potential split PO detected (combined ₹${combinedRecent} across ${recentSupplierPos.length + 1} POs)`);
      }

      // Rule 3: Open exposure cap
      if (openExposure + po.totalAmount > settings.openExposureCap) {
        reasons.push(
          `Open payables exposure ₹${(openExposure + po.totalAmount).toLocaleString('en-IN')} exceeds cap ₹${settings.openExposureCap.toLocaleString('en-IN')}`
        );
      }

      // Department budget check
      if (po.department) {
        const dept = await Department.findById(po.department).session(session);
        if (dept && dept.spentToDate + po.totalAmount > dept.annualBudget) {
          reasons.push(`Department ${dept.code} budget overrun (spent ₹${dept.spentToDate} + ₹${po.totalAmount} > ₹${dept.annualBudget})`);
        }
      }

      const isFlagged = reasons.length > 0;
      const paymentDueDate = new Date(new Date(po.expectedEta).getTime() + 30 * 86400000);
      const earlyDiscountDeadline = new Date(new Date(po.expectedEta).getTime() + 10 * 86400000);

      const tx = await FinancialTransaction.create(
        [
          {
            txId: `TX-${Date.now().toString().slice(-6)}-${i + 1}`,
            order: order._id,
            purchaseOrder: po._id,
            department: po.department,
            type: 'PO_COMMITMENT',
            amount: po.totalAmount,
            baselineAmount: Number((baseline * po.quantity).toFixed(2)),
            invoiceNumber: `INV-${po.poNumber}`,
            zScore,
            isFlagged,
            flagReasons: reasons,
            groundTruthAnomaly: isFlagged,
            threeWayMatchStatus: 'PENDING',
            status: isFlagged ? 'FLAGGED' : 'VALIDATED',
          },
        ],
        { session }
      );
      transactions.push(tx[0]);

      const payment = await Payment.create(
        [
          {
            paymentId: `PAY-${Date.now().toString().slice(-6)}-${i + 1}`,
            purchaseOrder: po._id,
            order: order._id,
            supplier: po.supplier,
            amount: po.totalAmount,
            dueDate: paymentDueDate,
            earlyDiscountDeadline,
            status: 'ON_HOLD',
            flags: reasons,
          },
        ],
        { session }
      );
      payments.push(payment[0]);
      openExposure += po.totalAmount;

      if (isFlagged) {
        flaggedItems.push({
          poNumber: po.poNumber,
          poId: String(po._id),
          amount: po.totalAmount,
          zScore,
          reasons,
        });
        poAnomaliesMap.set(String(po._id), reasons);
      }
    }

    // Record freight commitment transactions if any
    for (let j = 0; j < shipments.length; j++) {
      const shp = shipments[j];
      if (shp.freightCost > 0) {
        const ftx = await FinancialTransaction.create(
          [
            {
              txId: `TX-FRT-${Date.now().toString().slice(-6)}-${j + 1}`,
              order: order._id,
              type: 'FREIGHT',
              amount: shp.freightCost,
              baselineAmount: shp.freightCost,
              zScore: 0,
              isFlagged: false,
              status: 'VALIDATED',
            },
          ],
          { session }
        );
        transactions.push(ftx[0]);
      }
    }

    if (flaggedItems.length > 0) {
      await createNotification({
        title: `Finance Anomaly Flagged (${order.orderId})`,
        message: flaggedItems.map((f) => `${f.poNumber}: ${f.reasons[0]}`).join(' | '),
        type: 'ANOMALY',
        targetRole: 'DIRECTOR',
        orderIdCode: order.orderId,
        link: '/finance',
      });
    }

    await completeAgentExecution(execution, {
      currentActivity: flaggedItems.length
        ? `Flagged ${flaggedItems.length} anomalous PO(s); open exposure ₹${openExposure.toLocaleString('en-IN')}`
        : `Validated ${transactions.length} transaction(s); open exposure ₹${openExposure.toLocaleString('en-IN')}`,
      outputSummary: {
        openExposure,
        flaggedCount: flaggedItems.length,
        flaggedItems,
        paymentCount: payments.length,
      },
    });

    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'FINANCE',
      action: flaggedItems.length ? 'ANOMALY_FLAGGED' : 'BUDGET_VALIDATED',
      level: flaggedItems.length ? 'WARN' : 'SUCCESS',
      detail: flaggedItems.length
        ? `Finance flagged ${flaggedItems.length} PO(s): ${flaggedItems.map((f) => `${f.poNumber} (${f.reasons[0]})`).join('; ')}.`
        : `Budget and exposure validated (₹${openExposure.toLocaleString('en-IN')} open payables).`,
      durationMs: execution.durationMs,
    });

    return {
      execution,
      openExposure,
      flaggedItems,
      poAnomaliesMap,
      transactions,
      payments,
    };
  } catch (err) {
    await failAgentExecution(execution, err);
    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'FINANCE',
      action: 'FINANCE_ERROR',
      level: 'ERROR',
      detail: err.message,
    });
    throw err;
  }
}
