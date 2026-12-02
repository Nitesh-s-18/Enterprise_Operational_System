import { ProductionTask } from '../models/index.js';
import {
  startAgentExecution,
  completeAgentExecution,
  failAgentExecution,
  logAgentActivity,
  createNotification,
} from '../services/auditService.js';

/**
 * Pure JS Schedule & Slack Calculation:
 * Completion = latest ETA + production days
 * Slack = due date - completion (days)
 * Status: ON_TRACK (slack >= 2), AT_RISK (0 <= slack < 2), DELAYED (slack < 0)
 */
export function evaluateScheduleStatus({ latestEta, productionDays, dueDate }) {
  const etaDate = new Date(latestEta || Date.now());
  const completionDate = new Date(etaDate.getTime() + productionDays * 86400000);
  const dueMs = new Date(dueDate).getTime();
  const slackDays = Math.floor((dueMs - completionDate.getTime()) / 86400000);

  let status = 'ON_TRACK';
  if (slackDays < 0) status = 'DELAYED';
  else if (slackDays < 2) status = 'AT_RISK';

  return { completionDate, slackDays, status };
}

export async function runOperationsAgent({
  order,
  product,
  purchaseOrders = [],
  shipments = [],
  flaggedItems = [],
  session = null,
}) {
  const execution = await startAgentExecution({
    order,
    orderIdCode: order.orderId,
    agentName: 'OPERATIONS',
    currentActivity: `Computing production timeline, slack, and bottlenecks for ${order.orderId}`,
    inputSummary: { productionDays: product.productionDays, poCount: purchaseOrders.length },
  });

  try {
    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'OPERATIONS',
      action: 'SCHEDULE_ANALYSIS_STARTED',
      level: 'INFO',
      detail: `Calculating completion ETA and critical path for ${order.orderId}.`,
    });

    const etaDates = [
      ...shipments.map((s) => new Date(s.estimatedArrivalDate).getTime()),
      ...purchaseOrders.map((p) => new Date(p.expectedEta).getTime()),
    ];
    const latestEta = etaDates.length ? new Date(Math.max(...etaDates)) : new Date();
    const prodDays = Number(product.productionDays || 3);

    const { completionDate, slackDays, status } = evaluateScheduleStatus({
      latestEta,
      productionDays: prodDays,
      dueDate: order.dueDate,
    });

    const blockers = [];
    for (const po of purchaseOrders) {
      if (['DRAFT', 'PENDING_APPROVAL'].includes(po.status)) {
        blockers.push(`PO ${po.poNumber} awaiting human approval`);
      } else if (['ORDERED', 'IN_TRANSIT'].includes(po.status)) {
        blockers.push(`PO ${po.poNumber} inbound material in transit`);
      }
    }
    for (const flag of flaggedItems) {
      blockers.push(`Finance hold on ${flag.poNumber}: ${flag.reasons[0]}`);
    }

    // Create Gantt-style production tasks
    const prepStart = latestEta;
    const prepEnd = new Date(prepStart.getTime() + 1 * 86400000);
    const mfgEnd = completionDate;
    const task1Id = `TSK-${order.orderId}-1`;
    const task2Id = `TSK-${order.orderId}-2`;

    const tasks = await ProductionTask.insertMany(
      [
        {
          taskId: task1Id,
          order: order._id,
          stageName: purchaseOrders.length ? 'Inbound Receiving & Quality Check' : 'Stock Picking & Staging',
          workCenter: 'Receiving & QC Dock',
          startDate: prepStart,
          endDate: prepEnd,
          durationDays: 1,
          progressPct: purchaseOrders.length ? 0 : 100,
          status: blockers.length ? 'BLOCKED' : purchaseOrders.length ? 'PENDING' : 'COMPLETED',
          blockers,
          isCriticalPath: true,
        },
        {
          taskId: task2Id,
          order: order._id,
          stageName: `${product.name} Assembly & Testing`,
          workCenter: 'Assembly Line A',
          startDate: prepEnd,
          endDate: mfgEnd,
          durationDays: Math.max(1, prodDays - 1),
          dependsOn: task1Id,
          progressPct: 0,
          status: blockers.length ? 'BLOCKED' : 'PENDING',
          blockers: blockers.length ? ['Depends on material clearance'] : [],
          isCriticalPath: true,
        },
      ],
      { session }
    );

    order.operationsStatus = status;
    order.slackDays = slackDays;
    order.estimatedCompletionDate = completionDate;
    order.promisedDeliveryDate = completionDate;
    await order.save({ session });

    if (status === 'DELAYED' || status === 'AT_RISK') {
      await createNotification({
        title: `Operations ${status}: ${order.orderId}`,
        message: `Estimated completion has ${slackDays} day(s) slack vs due date. ${blockers[0] || ''}`.trim(),
        type: 'DELAY',
        targetRole: 'ALL',
        orderIdCode: order.orderId,
        link: '/operations',
      });
    }

    await completeAgentExecution(execution, {
      currentActivity: `Operations rated ${status} (${slackDays}d slack)`,
      outputSummary: {
        operationsStatus: status,
        slackDays,
        latestEta,
        estimatedCompletionDate: completionDate,
        blockers,
        taskCount: tasks.length,
      },
    });

    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'OPERATIONS',
      action: 'OPERATIONS_SCHEDULED',
      level: status === 'DELAYED' ? 'WARN' : status === 'AT_RISK' ? 'WARN' : 'SUCCESS',
      detail: `Operations status: ${status} (${slackDays} days slack). Blockers: ${blockers.length ? blockers.join('; ') : 'None'}.`,
      durationMs: execution.durationMs,
    });

    return { execution, operationsStatus: status, slackDays, completionDate, blockers, tasks };
  } catch (err) {
    await failAgentExecution(execution, err);
    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'OPERATIONS',
      action: 'OPERATIONS_ERROR',
      level: 'ERROR',
      detail: err.message,
    });
    throw err;
  }
}
