import { ProductionTask, Order, PurchaseOrder, Approval, Inventory } from '../models/index.js';
import { evaluateScheduleStatus } from '../agents/operationsAgent.js';
import { logAgentActivity, createNotification } from '../services/auditService.js';
import { emitSyncEvent } from '../services/socketService.js';

export async function listOperationsData(req, res, next) {
  try {
    const [tasks, orders, pendingPos] = await Promise.all([
      ProductionTask.find({}).populate('order').sort({ startDate: 1 }),
      Order.find({ status: { $ne: 'Cancelled' } }).populate('product customer').sort({ dueDate: 1 }),
      PurchaseOrder.find({ status: { $in: ['PENDING_APPROVAL', 'ORDERED', 'IN_TRANSIT'] } }).populate('supplier material'),
    ]);

    const activeOrders = orders.filter((o) => o.status !== 'Completed');
    const onTrackCount = orders.filter((o) => o.operationsStatus === 'ON_TRACK').length;
    const otifRatePct = orders.length ? Number(((onTrackCount / orders.length) * 100).toFixed(1)) : 100;

    const bottlenecks = [];
    for (const t of tasks) {
      if (t.status === 'BLOCKED' || (t.blockers && t.blockers.length > 0)) {
        bottlenecks.push({
          taskId: t.taskId,
          orderId: t.order?.orderId || 'N/A',
          workCenter: t.workCenter,
          stageName: t.stageName,
          blockers: t.blockers,
        });
      }
    }

    res.json({
      tasks,
      orders: activeOrders,
      pendingPos,
      summary: {
        otifRatePct,
        onTrackCount: activeOrders.filter((o) => o.operationsStatus === 'ON_TRACK').length,
        atRiskCount: activeOrders.filter((o) => o.operationsStatus === 'AT_RISK').length,
        delayedCount: activeOrders.filter((o) => o.operationsStatus === 'DELAYED').length,
        bottlenecks,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateTaskProgress(req, res, next) {
  try {
    const { progressPct, status, delayDays = 0, blockerReason } = req.validatedBody;
    const task = await ProductionTask.findById(req.params.id);
    if (!task) return res.status(404).json({ error: 'Production task not found' });

    const order = await Order.findById(task.order);
    if (!order) return res.status(404).json({ error: 'Linked order not found' });

    // Prevent starting production before approvals & material delivery
    if ((status === 'IN_PROGRESS' || status === 'COMPLETED' || (typeof progressPct === 'number' && progressPct > 0)) && status !== 'BLOCKED') {
      const pendingApprovals = await Approval.countDocuments({ order: order._id, status: 'PENDING' });
      if (pendingApprovals > 0) {
        return res.status(409).json({
          error: `Cannot advance production for ${order.orderId} while ${pendingApprovals} approval(s) are PENDING.`,
        });
      }
      if (['Awaiting Approval', 'Materials Ordered'].includes(order.status)) {
        return res.status(409).json({
          error: `Cannot start production while order ${order.orderId} is "${order.status}" (materials not yet delivered).`,
        });
      }
    }

    if (typeof progressPct === 'number') task.progressPct = Math.min(100, Math.max(0, progressPct));
    if (status) {
      task.status = status;
      if (status === 'COMPLETED') {
        task.progressPct = 100;
        task.blockers = [];
      }
    }

    // Handle simulated production delay or bottleneck blocking
    let delayAlert = null;
    if (delayDays > 0 || status === 'BLOCKED' || blockerReason) {
      if (delayDays > 0) {
        task.endDate = new Date(task.endDate.getTime() + delayDays * 86400000);
        task.durationDays += delayDays;
      }
      if (blockerReason) {
        task.blockers = [...new Set([...(task.blockers || []), blockerReason])];
      }
      if (delayDays > 0 && !status) {
        task.status = 'BLOCKED';
      }
    }

    await task.save();

    // Recalculate Order completion, slack, status & inventory consumption
    const allTasks = await ProductionTask.find({ order: order._id });
    const latestTaskEnd = new Date(Math.max(...allTasks.map((t) => new Date(t.endDate).getTime())));

    if (delayDays > 0 || status === 'BLOCKED') {
      const sched = evaluateScheduleStatus({
        latestEta: latestTaskEnd,
        productionDays: 0,
        dueDate: order.dueDate,
      });
      order.estimatedCompletionDate = latestTaskEnd;
      order.slackDays = sched.slackDays;
      order.operationsStatus = sched.status;

      if (sched.status === 'DELAYED' || sched.status === 'AT_RISK') {
        const alertMsg = `Production delay on ${order.orderId} (${task.taskId}): ${blockerReason || `+${delayDays}d delay`}. Schedule is ${sched.status} (${sched.slackDays}d slack).`;
        order.managementSummary = `${order.managementSummary ? order.managementSummary + ' ' : ''}[ALERT] ${alertMsg}`;
        delayAlert = await createNotification({
          title: `Orchestrator Alert: ${order.orderId} ${sched.status}`,
          message: alertMsg,
          type: 'DELAY',
          targetRole: 'ALL',
          orderIdCode: order.orderId,
          link: '/operations',
        });

        await logAgentActivity({
          order,
          orderIdCode: order.orderId,
          agentName: 'ORCHESTRATOR',
          action: 'CRITICAL_DELAY_ALERT',
          level: 'WARN',
          detail: alertMsg,
        });
      }
    }

    const allCompleted = allTasks.length > 0 && allTasks.every((t) => t.status === 'COMPLETED');
    const anyInProgress = allTasks.some((t) => t.status === 'IN_PROGRESS' || t.progressPct > 0);

    if (allCompleted && order.status !== 'Completed') {
      order.status = 'Completed';
      order.operationsStatus = 'ON_TRACK';
      order.timeline.push({
        status: 'Completed',
        timestamp: new Date(),
        note: `All production stages completed by ${req.user?.name || 'Operations'}.`,
        actor: req.user?.name || 'Operations',
      });

      // Consume reserved materials from on-hand & reserved stock
      for (const entry of order.bomSnapshot || []) {
        if (entry.material && entry.reservedQty > 0) {
          const mat = await Inventory.findById(entry.material);
          if (mat) {
            mat.onHandStock = Math.max(0, mat.onHandStock - entry.reservedQty);
            mat.reservedStock = Math.max(0, mat.reservedStock - entry.reservedQty);
            await mat.save();
          }
        }
      }

      await logAgentActivity({
        order,
        orderIdCode: order.orderId,
        agentName: 'OPERATIONS',
        action: 'PRODUCTION_COMPLETED',
        level: 'SUCCESS',
        detail: `Order ${order.orderId} production completed and inventory consumed.`,
      });
    } else if (anyInProgress && order.status === 'Ready for Production') {
      order.status = 'In Production';
      order.timeline.push({
        status: 'In Production',
        timestamp: new Date(),
        note: `Production started on ${task.stageName}.`,
        actor: req.user?.name || 'Operations',
      });

      await logAgentActivity({
        order,
        orderIdCode: order.orderId,
        agentName: 'OPERATIONS',
        action: 'PRODUCTION_STARTED',
        level: 'INFO',
        detail: `Production started for ${order.orderId} (${task.taskId}).`,
      });
    }

    await order.save();

    emitSyncEvent('operations:updated', { task, orderId: order.orderId, operationsStatus: order.operationsStatus });
    emitSyncEvent('order:updated', { order });
    if (allCompleted) emitSyncEvent('inventory:updated', { orderId: order.orderId });
    emitSyncEvent('dashboard:updated', { source: 'operations' });

    res.json({ task, order, delayAlert });
  } catch (err) {
    next(err);
  }
}
