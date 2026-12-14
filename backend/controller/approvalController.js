import {
  Approval,
  PurchaseOrder,
  Order,
  Payment,
  Inventory,
  Department,
  ProductionTask,
  FinancialTransaction,
  Shipment,
} from '../models/index.js';
import { runWithTransaction } from '../config/db.js';
import { proposeNextBestVendorForPO } from '../agents/procurementAgent.js';
import { reselectAlternativeVendor } from '../services/syncService.js';
import { logAgentActivity, createNotification } from '../services/auditService.js';
import { emitSyncEvent } from '../services/socketService.js';

export async function listApprovals(req, res, next) {
  try {
    const { status } = req.query;
    const filter = {};
    if (status) filter.status = status;

    const approvals = await Approval.find(filter)
      .populate({
        path: 'purchaseOrder',
        populate: { path: 'supplier material' },
      })
      .populate('order decisionBy requestedBy')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ approvals });
  } catch (err) {
    next(err);
  }
}

export async function decideApproval(req, res, next) {
  try {
    const { action, reason, switchToNextBestVendor } = req.validatedBody;
    const approvalPre = await Approval.findById(req.params.id).populate('order purchaseOrder');
    if (!approvalPre) return res.status(404).json({ error: 'Approval record not found' });

    if (approvalPre.status !== 'PENDING' && approvalPre.status !== 'MODIFICATION_REQUESTED') {
      return res.status(409).json({ error: `Approval ${approvalPre.approvalId} is already ${approvalPre.status}` });
    }

    // Strict backend RBAC enforcement by approval tier
    const userRole = req.user.role;
    if (userRole === 'VIEWER') {
      return res.status(403).json({ error: 'VIEWER role is read-only and cannot act on approvals.' });
    }
    if (approvalPre.requiredRole === 'DIRECTOR' && !['DIRECTOR', 'ADMIN'].includes(userRole)) {
      return res.status(403).json({
        error: `Forbidden: ${approvalPre.approvalId} requires DIRECTOR authorization (amount ₹${approvalPre.amount.toLocaleString('en-IN')}, risk ${approvalPre.riskLevel}).`,
      });
    }
    if (approvalPre.requiredRole === 'MANAGER' && !['MANAGER', 'DIRECTOR', 'ADMIN'].includes(userRole)) {
      return res.status(403).json({
        error: `Forbidden: ${approvalPre.approvalId} requires MANAGER or higher authorization.`,
      });
    }

    if (action === 'APPROVE') {
      const txResult = await runWithTransaction(async (session) => {
        const approval = await Approval.findById(req.params.id).session(session);
        const po = approval.purchaseOrder ? await PurchaseOrder.findById(approval.purchaseOrder).session(session) : null;
        const order = await Order.findById(approval.order).session(session);

        approval.status = 'APPROVED';
        approval.decisionBy = req.user._id;
        approval.decisionByName = req.user.name;
        approval.decidedAt = new Date();
        approval.history.push({
          action: 'APPROVED',
          actorName: req.user.name,
          actorRole: userRole,
          note: reason || 'Authorized for procurement execution',
        });
        await approval.save({ session });

        if (po) {
          po.status = 'ORDERED';
          await po.save({ session });

          await Shipment.updateMany(
            { purchaseOrder: po._id },
            { $set: { authorized: true } },
            { session }
          );
          await Payment.updateOne({ purchaseOrder: po._id }, { $set: { status: 'SCHEDULED' } }, { session });
          await FinancialTransaction.updateMany({ purchaseOrder: po._id }, { $set: { status: 'VALIDATED' } }, { session });
          await Inventory.updateOne({ _id: po.material }, { $inc: { incomingPoQty: po.quantity } }, { session });
          if (po.department) {
            await Department.updateOne({ _id: po.department }, { $inc: { spentToDate: po.totalAmount } }, { session });
          }
        }

        const remainingPending = await Approval.countDocuments({ order: order._id, status: 'PENDING' }).session(session);
        if (remainingPending === 0 && order.status === 'Awaiting Approval') {
          order.status = 'Materials Ordered';
          order.timeline.push({
            status: 'Materials Ordered',
            timestamp: new Date(),
            note: `All approvals cleared by ${req.user.name}; POs dispatched to suppliers & shipments authorized.`,
            actor: req.user.name,
          });
          await order.save({ session });

          await ProductionTask.updateMany(
            { order: order._id, status: 'BLOCKED' },
            {
              $set: {
                status: 'PENDING',
                blockers: ['POs approved — awaiting inbound shipment delivery'],
              },
            },
            { session }
          );
        }

        return { approval, order, po };
      });

      await logAgentActivity({
        order: txResult.order,
        orderIdCode: txResult.order.orderId,
        agentName: 'APPROVAL',
        action: 'APPROVAL_GRANTED',
        level: 'SUCCESS',
        detail: `${txResult.approval.approvalId} (₹${txResult.approval.amount.toLocaleString('en-IN')}) approved by ${req.user.name} (${userRole}).`,
      });
      await logAgentActivity({
        order: txResult.order,
        orderIdCode: txResult.order.orderId,
        agentName: 'ORCHESTRATOR',
        action: 'EXECUTION_UNLOCKED',
        level: 'INFO',
        detail: `PO ${txResult.po?.poNumber || '-'} ordered, finance payment scheduled, and transport authorized.`,
      });

      emitSyncEvent('approval:approved', { approval: txResult.approval, orderId: txResult.order.orderId });
      emitSyncEvent('procurement:updated', { poNumber: txResult.po?.poNumber });
      emitSyncEvent('finance:updated', { orderId: txResult.order.orderId });
      emitSyncEvent('shipment:updated', { orderId: txResult.order.orderId });
      emitSyncEvent('inventory:updated', { orderId: txResult.order.orderId });
      emitSyncEvent('operations:updated', { orderId: txResult.order.orderId });
      emitSyncEvent('order:updated', { order: txResult.order });
      emitSyncEvent('dashboard:updated', { source: 'approval_approved' });

      return res.json({ approval: txResult.approval, orderStatus: txResult.order.status });
    }

    if (action === 'REJECT') {
      const txResult = await runWithTransaction(async (session) => {
        const approval = await Approval.findById(req.params.id).session(session);
        const po = approval.purchaseOrder ? await PurchaseOrder.findById(approval.purchaseOrder).session(session) : null;
        const order = await Order.findById(approval.order).session(session);

        approval.status = 'REJECTED';
        approval.decisionBy = req.user._id;
        approval.decisionByName = req.user.name;
        approval.decidedAt = new Date();
        approval.rejectionReason = reason || 'Rejected by approver';
        approval.history.push({
          action: 'REJECTED',
          actorName: req.user.name,
          actorRole: userRole,
          note: approval.rejectionReason,
        });
        await approval.save({ session });

        if (po) {
          po.status = 'REJECTED';
          po.rejectedSuppliers = [...(po.rejectedSuppliers || []), po.supplier];
          await po.save({ session });

          await Shipment.updateMany(
            { purchaseOrder: po._id },
            { $set: { authorized: false } },
            { session }
          );
          await Payment.updateOne(
            { purchaseOrder: po._id },
            { $set: { status: 'ON_HOLD', flags: ['PO Rejected'] } },
            { session }
          );
          await FinancialTransaction.updateMany(
            { purchaseOrder: po._id },
            { $set: { status: 'REJECTED' } },
            { session }
          );
        }

        await ProductionTask.updateMany(
          { order: order._id, status: { $ne: 'COMPLETED' } },
          {
            $set: {
              status: 'BLOCKED',
              blockers: [`PO ${po?.poNumber || ''} rejected: ${approval.rejectionReason}`],
            },
          },
          { session }
        );

        return { approval, po, order };
      });

      await logAgentActivity({
        order: txResult.order,
        orderIdCode: txResult.order.orderId,
        agentName: 'APPROVAL',
        action: 'APPROVAL_REJECTED',
        level: 'WARN',
        detail: `${txResult.approval.approvalId} rejected by ${req.user.name}: ${txResult.approval.rejectionReason}.`,
      });
      await logAgentActivity({
        order: txResult.order,
        orderIdCode: txResult.order.orderId,
        agentName: 'ORCHESTRATOR',
        action: 'REJECTION_NOTIFIED',
        level: 'WARN',
        detail: `Orchestrator notified of ${txResult.approval.approvalId} rejection; purchase execution blocked.`,
      });

      await createNotification({
        title: `Approval Rejected (${txResult.approval.approvalId})`,
        message: `${req.user.name} rejected PO ${txResult.po?.poNumber || ''}: ${txResult.approval.rejectionReason}`,
        type: 'ALERT',
        targetRole: 'ALL',
        orderIdCode: txResult.order.orderId,
        link: '/procurement',
      });

      emitSyncEvent('approval:rejected', { approval: txResult.approval, orderId: txResult.order.orderId });
      emitSyncEvent('procurement:updated', { poNumber: txResult.po?.poNumber });
      emitSyncEvent('finance:updated', { orderId: txResult.order.orderId });
      emitSyncEvent('operations:updated', { orderId: txResult.order.orderId });
      emitSyncEvent('dashboard:updated', { source: 'approval_rejected' });

      let nextBestProposal = null;
      let alternativeCreated = null;
      if (txResult.po && switchToNextBestVendor) {
        try {
          nextBestProposal = await proposeNextBestVendorForPO(txResult.po._id);
          if (nextBestProposal.available) {
            alternativeCreated = await reselectAlternativeVendor(txResult.po._id, req.user);
          }
        } catch (altErr) {
          nextBestProposal = { available: false, message: altErr.message };
        }
      }

      return res.json({ approval: txResult.approval, nextBestProposal, alternativeCreated });
    }

    // REQUEST_MODIFICATION
    const approval = await Approval.findById(req.params.id).populate('order');
    approval.status = 'MODIFICATION_REQUESTED';
    approval.modificationNotes = reason || 'Requested vendor/price modification';
    approval.history.push({
      action: 'MODIFICATION_REQUESTED',
      actorName: req.user.name,
      actorRole: userRole,
      note: approval.modificationNotes,
    });
    await approval.save();

    await createNotification({
      title: `Modification Requested (${approval.approvalId})`,
      message: `${req.user.name} requested changes: ${approval.modificationNotes}`,
      type: 'APPROVAL',
      targetRole: 'MANAGER',
      orderIdCode: approval.order.orderId,
      link: '/approvals',
    });

    await logAgentActivity({
      order: approval.order,
      orderIdCode: approval.order.orderId,
      agentName: 'APPROVAL',
      action: 'MODIFICATION_REQUESTED',
      level: 'INFO',
      detail: `${approval.approvalId} modification requested by ${req.user.name}: ${approval.modificationNotes}`,
    });

    emitSyncEvent('approval:requested', { approval, orderId: approval.order.orderId }, { roles: ['MANAGER', 'ADMIN'] });
    emitSyncEvent('dashboard:updated', { source: 'approval_modification' });

    res.json({ approval });
  } catch (err) {
    next(err);
  }
}
