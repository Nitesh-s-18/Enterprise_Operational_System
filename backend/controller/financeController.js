import {
  Payment,
  FinancialTransaction,
  Department,
  Setting,
  PurchaseOrder,
  Order,
  Approval,
} from '../models/index.js';
import { evaluateAnomalyPrecisionRecall, computeZScore } from '../services/statisticsService.js';
import { determineApprovalTier } from '../services/policyService.js';
import { logAgentActivity, createNotification } from '../services/auditService.js';
import { emitSyncEvent } from '../services/socketService.js';

export async function listFinanceData(req, res, next) {
  try {
    const [payments, transactions, departments, settings] = await Promise.all([
      Payment.find({}).populate('supplier order purchaseOrder').sort({ dueDate: 1 }),
      FinancialTransaction.find({}).populate('order purchaseOrder department').sort({ createdAt: -1 }),
      Department.find({}).sort({ code: 1 }),
      Setting.findOne({ key: 'GLOBAL' }).lean(),
    ]);

    const openExposure = payments
      .filter((p) => ['UNPAID', 'SCHEDULED', 'OVERDUE', 'ON_HOLD'].includes(p.status))
      .reduce((acc, p) => acc + p.amount, 0);

    // Payables ageing buckets (0-30, 31-60, 60+ days past due)
    const now = Date.now();
    const ageing = { '0-30 Days': 0, '31-60 Days': 0, '60+ Days': 0 };
    for (const p of payments) {
      if (p.status === 'PAID') continue;
      const daysDiff = Math.max(0, Math.floor((now - new Date(p.dueDate).getTime()) / 86400000));
      if (daysDiff <= 30) ageing['0-30 Days'] += p.amount;
      else if (daysDiff <= 60) ageing['31-60 Days'] += p.amount;
      else ageing['60+ Days'] += p.amount;
    }

    const anomalyRecords = transactions.map((t) => ({
      predicted: Boolean(t.isFlagged),
      actual: Boolean(t.groundTruthAnomaly),
    }));
    const anomalyMetrics = evaluateAnomalyPrecisionRecall(anomalyRecords);

    res.json({
      payments,
      transactions,
      departments,
      summary: {
        openExposure,
        exposureCap: settings?.openExposureCap ?? 500000,
        flaggedCount: transactions.filter((t) => t.isFlagged).length,
        ageing: Object.entries(ageing).map(([bucket, amount]) => ({ bucket, amount })),
        anomalyMetrics,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function settlePayment(req, res, next) {
  try {
    const payment = await Payment.findById(req.params.id).populate('purchaseOrder order');
    if (!payment) return res.status(404).json({ error: 'Payment not found' });

    if (payment.status === 'PAID') {
      return res.status(409).json({ error: `Payment ${payment.paymentId} is already PAID (double-payment prevented).` });
    }

    if (payment.status === 'ON_HOLD') {
      return res.status(409).json({
        error: 'Cannot settle payment while ON_HOLD pending human approval or anomaly resolution.',
      });
    }

    payment.status = 'PAID';
    payment.paidDate = new Date();
    await payment.save();

    if (payment.purchaseOrder) {
      await PurchaseOrder.updateOne(
        { _id: payment.purchaseOrder._id },
        { $set: { goodsReceiptVerified: true } }
      );
      await FinancialTransaction.updateMany(
        { purchaseOrder: payment.purchaseOrder._id },
        { $set: { status: 'SETTLED', threeWayMatchStatus: 'MATCHED' } }
      );
    }

    await logAgentActivity({
      order: payment.order,
      orderIdCode: payment.order?.orderId || 'FINANCE',
      agentName: 'FINANCE',
      action: 'PAYMENT_SETTLED',
      level: 'SUCCESS',
      detail: `Payment ${payment.paymentId} (₹${payment.amount.toLocaleString('en-IN')}) settled by ${req.user?.name || 'System'}.`,
    });

    emitSyncEvent('finance:updated', { paymentId: payment.paymentId, status: 'PAID' });
    emitSyncEvent('dashboard:updated', { source: 'finance_payment' });

    res.json({ payment });
  } catch (err) {
    next(err);
  }
}

export async function createFinancialTransaction(req, res, next) {
  try {
    const { orderId, purchaseOrderId, departmentCode, type, amount, baselineAmount, invoiceNumber } = req.validatedBody;
    const settings = (await Setting.findOne({ key: 'GLOBAL' }).lean()) || {
      openExposureCap: 500000,
      priceAnomalyPctThreshold: 15,
      zScoreThreshold: 2.0,
      autoApproveThreshold: 20000,
      directorApproveThreshold: 60000,
    };

    const dept = departmentCode ? await Department.findOne({ code: departmentCode.toUpperCase() }) : null;
    const order = orderId ? await Order.findById(orderId) : null;
    const po = purchaseOrderId ? await PurchaseOrder.findById(purchaseOrderId) : null;

    const baseline = Number(baselineAmount || amount);
    const pctAbove = baseline > 0 ? ((amount - baseline) / baseline) * 100 : 0;

    const historicalAmounts = (await FinancialTransaction.find({ type }).limit(20).lean()).map((t) => t.amount);
    const zScore = computeZScore(amount, historicalAmounts.length ? historicalAmounts : [baseline]);

    const reasons = [];
    if (pctAbove > (settings.priceAnomalyPctThreshold ?? 15)) {
      reasons.push(`Amount ₹${amount} is ${pctAbove.toFixed(1)}% above baseline ₹${baseline}`);
    }
    if (Math.abs(zScore) > (settings.zScoreThreshold ?? 2.0)) {
      reasons.push(`Z-score ${zScore} exceeds ±${settings.zScoreThreshold ?? 2.0}`);
    }
    if (invoiceNumber) {
      const dupInv = await FinancialTransaction.findOne({ invoiceNumber });
      if (dupInv) reasons.push(`Duplicate invoice number ${invoiceNumber} (matches ${dupInv.txId})`);
    }
    if (dept && dept.spentToDate + amount > dept.annualBudget) {
      reasons.push(`Department ${dept.code} budget overrun (spent ₹${dept.spentToDate} + ₹${amount} > ₹${dept.annualBudget})`);
    }

    const unpaid = await Payment.find({ status: { $in: ['UNPAID', 'SCHEDULED', 'OVERDUE', 'ON_HOLD'] } }).lean();
    const openExposure = unpaid.reduce((acc, p) => acc + p.amount, 0);
    if (openExposure + amount > (settings.openExposureCap ?? 500000)) {
      reasons.push(`Open exposure ₹${(openExposure + amount).toLocaleString('en-IN')} exceeds cap ₹${settings.openExposureCap.toLocaleString('en-IN')}`);
    }

    const isFlagged = reasons.length > 0;
    const tx = await FinancialTransaction.create({
      txId: `TX-${Date.now().toString().slice(-6)}`,
      order: order?._id || null,
      purchaseOrder: po?._id || null,
      department: dept?._id || null,
      type,
      amount,
      baselineAmount: baseline,
      invoiceNumber: invoiceNumber || undefined,
      zScore,
      isFlagged,
      flagReasons: reasons,
      groundTruthAnomaly: isFlagged,
      status: isFlagged ? 'FLAGGED' : 'VALIDATED',
    });

    let escalatedApproval = null;
    if (isFlagged) {
      const { riskLevel, requiredRole } = determineApprovalTier({ amount, financeFlagged: true, settings });
      if (order) {
        escalatedApproval = await Approval.create({
          approvalId: `APR-FIN-${Date.now().toString().slice(-6)}`,
          order: order._id,
          purchaseOrder: po?._id || null,
          type: 'HIGH_RISK_FINANCE',
          amount,
          riskLevel,
          requiredRole,
          status: 'PENDING',
          financeFlagged: true,
          flagSummary: reasons,
          requestedBy: req.user._id,
          requestedByName: 'Finance Agent',
          history: [{ action: 'REQUESTED', actorName: 'Finance Agent', actorRole: 'SYSTEM', note: reasons.join('; ') }],
        });
      }

      await createNotification({
        title: `Finance Anomaly Detected (${tx.txId})`,
        message: reasons.join(' | '),
        type: 'ANOMALY',
        targetRole: 'DIRECTOR',
        orderIdCode: order?.orderId || '',
        link: '/finance',
      });

      await logAgentActivity({
        order,
        orderIdCode: order?.orderId || 'FINANCE',
        agentName: 'FINANCE',
        action: 'ANOMALY_ESCALATED',
        level: 'WARN',
        detail: `${tx.txId} flagged (${reasons[0]}) and escalated to Orchestrator/Director.`,
      });
    }

    emitSyncEvent('finance:updated', { tx });
    if (isFlagged) {
      emitSyncEvent('finance:anomaly', { tx, reasons }, { roles: ['ADMIN', 'DIRECTOR', 'MANAGER'] });
    }
    if (escalatedApproval) {
      emitSyncEvent('approval:requested', { approval: escalatedApproval }, { roles: [escalatedApproval.requiredRole, 'ADMIN'] });
    }
    emitSyncEvent('dashboard:updated', { source: 'finance_tx' });

    res.status(201).json({ transaction: tx, escalatedApproval });
  } catch (err) {
    next(err);
  }
}
