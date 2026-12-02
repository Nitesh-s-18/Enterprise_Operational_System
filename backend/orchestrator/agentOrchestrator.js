import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import {
  Order,
  Product,
  Approval,
  PurchaseOrder,
  Payment,
  Setting,
  Inventory,
  Shipment,
} from '../models/index.js';
import { runWithTransaction } from '../config/db.js';
import { runInventoryAgent } from '../agents/inventoryAgent.js';
import { runProcurementAgent } from '../agents/procurementAgent.js';
import { runTransportAgent } from '../agents/transportAgent.js';
import { runFinanceAgent } from '../agents/financeAgent.js';
import { runOperationsAgent } from '../agents/operationsAgent.js';
import { generateManagementSummary } from '../services/llmService.js';
import { determineApprovalTier } from '../services/policyService.js';
import { emitSyncEvent } from '../services/socketService.js';
import {
  startAgentExecution,
  completeAgentExecution,
  failAgentExecution,
  logAgentActivity,
  createNotification,
} from '../services/auditService.js';

export { determineApprovalTier };

const OrchestratorState = Annotation.Root({
  orderDoc: Annotation(),
  productDoc: Annotation(),
  settings: Annotation(),
  actorName: Annotation(),
  actorId: Annotation(),
  inventoryResult: Annotation(),
  procurementResult: Annotation(),
  transportResult: Annotation(),
  financeResult: Annotation(),
  operationsResult: Annotation(),
  approvalsCreated: Annotation({ reducer: (a, b) => b ?? a, default: () => [] }),
  managementSummary: Annotation({ reducer: (a, b) => b ?? a, default: () => '' }),
});

/**
 * Runs the full multi-agent LangGraph.js orchestration workflow inside a DB transaction (when supported).
 */
export async function orchestrateOrder(orderId, { actorName = 'System', actorId = null } = {}) {
  const initialOrder = await Order.findById(orderId);
  if (!initialOrder) throw new Error('Order not found');

  // Rule: block duplicate processing of an already orchestrated order
  if (initialOrder.orchestrationStatus === 'COMPLETED' || initialOrder.orchestrationStatus === 'RUNNING') {
    throw new Error(`Duplicate orchestration blocked: order ${initialOrder.orderId} is already ${initialOrder.orchestrationStatus}`);
  }

  initialOrder.orchestrationStatus = 'RUNNING';
  await initialOrder.save();

  const orchExecution = await startAgentExecution({
    order: initialOrder,
    orderIdCode: initialOrder.orderId,
    agentName: 'ORCHESTRATOR',
    currentActivity: `Orchestrating multi-agent workflow for ${initialOrder.orderId}`,
    inputSummary: { orderId: initialOrder.orderId, quantity: initialOrder.quantity },
  });

  await logAgentActivity({
    order: initialOrder,
    orderIdCode: initialOrder.orderId,
    executionId: orchExecution.executionId,
    agentName: 'ORCHESTRATOR',
    action: 'NEW_ORDER_RECEIVED',
    level: 'INFO',
    detail: `Orchestrator received order ${initialOrder.orderId} (${initialOrder.quantity}x ${initialOrder.productName}).`,
  });

  try {
    const finalResult = await runWithTransaction(async (session) => {
      const orderDoc = await Order.findById(orderId).session(session);
      const productDoc = await Product.findById(orderDoc.product).session(session);
      const settings = (await Setting.findOne({ key: 'GLOBAL' }).session(session)) || {
        autoApproveThreshold: 20000,
        directorApproveThreshold: 60000,
        safetyStockZ: 1.65,
      };

      const graph = new StateGraph(OrchestratorState)
        .addNode('inventory', async (state) => {
          const inventoryResult = await runInventoryAgent({
            order: state.orderDoc,
            product: state.productDoc,
            safetyStockZ: state.settings.safetyStockZ ?? 1.65,
            session,
          });
          return { inventoryResult };
        })
        .addNode('procurement', async (state) => {
          const procurementResult = await runProcurementAgent({
            order: state.orderDoc,
            product: state.productDoc,
            shortages: state.inventoryResult.shortages,
            session,
          });
          return { procurementResult };
        })
        .addNode('transport', async (state) => {
          const transportResult = await runTransportAgent({
            order: state.orderDoc,
            product: state.productDoc,
            purchaseOrders: state.procurementResult.purchaseOrders,
            session,
          });
          return { transportResult };
        })
        .addNode('finance', async (state) => {
          const financeResult = await runFinanceAgent({
            order: state.orderDoc,
            purchaseOrders: state.procurementResult.purchaseOrders,
            shipments: state.transportResult.shipments,
            session,
          });
          return { financeResult };
        })
        .addNode('operations', async (state) => {
          const operationsResult = await runOperationsAgent({
            order: state.orderDoc,
            product: state.productDoc,
            purchaseOrders: state.procurementResult.purchaseOrders,
            shipments: state.transportResult.shipments,
            flaggedItems: state.financeResult.flaggedItems,
            session,
          });
          return { operationsResult };
        })
        .addNode('consolidate_and_approve', async (state) => {
          const pos = state.procurementResult.purchaseOrders;
          const anomaliesMap = state.financeResult.poAnomaliesMap;
          const approvalsCreated = [];

          // Conflict resolution logging: cost vs speed tradeoff
          for (const rankEntry of state.procurementResult.supplierRankings || []) {
            const cheapest = [...rankEntry.candidates].sort((a, b) => a.unitPrice - b.unitPrice)[0];
            if (cheapest && cheapest.supplierCode !== rankEntry.selected.supplierCode) {
              await logAgentActivity({
                order: state.orderDoc,
                orderIdCode: state.orderDoc.orderId,
                executionId: orchExecution.executionId,
                agentName: 'ORCHESTRATOR',
                action: 'COST_SPEED_CONFLICT_RESOLVED',
                level: 'INFO',
                detail: `Resolved cost vs speed conflict for ${rankEntry.materialId}: chose ${rankEntry.selected.supplierName} (₹${rankEntry.selected.unitPrice}, ${rankEntry.selected.leadDays}d) over cheapest ${cheapest.supplierName} (₹${cheapest.unitPrice}, ${cheapest.leadDays}d) to protect deadline.`,
              });
            }
          }

          let anyPendingHumanApproval = false;

          for (let i = 0; i < pos.length; i++) {
            const po = pos[i];
            const flagReasons = anomaliesMap.get(String(po._id)) || [];
            const financeFlagged = flagReasons.length > 0;
            const { riskLevel, requiredRole } = determineApprovalTier({
              amount: po.totalAmount,
              financeFlagged,
              settings: state.settings,
            });

            const autoApproved = requiredRole === 'AUTO';
            if (!autoApproved) anyPendingHumanApproval = true;

            const approval = await Approval.create(
              [
                {
                  approvalId: `APR-${Date.now().toString().slice(-6)}-${i + 1}`,
                  order: state.orderDoc._id,
                  purchaseOrder: po._id,
                  type: financeFlagged ? 'HIGH_RISK_FINANCE' : 'PURCHASE_ORDER',
                  amount: po.totalAmount,
                  riskLevel,
                  requiredRole,
                  status: autoApproved ? 'AUTO_APPROVED' : 'PENDING',
                  financeFlagged,
                  flagSummary: flagReasons,
                  requestedBy: state.actorId || null,
                  requestedByName: 'Orchestrator Agent',
                  decisionByName: autoApproved ? 'Policy Auto-Approval' : null,
                  decidedAt: autoApproved ? new Date() : null,
                  deadline: new Date(Date.now() + 2 * 86400000),
                  history: [
                    {
                      action: autoApproved ? 'AUTO_APPROVED' : 'REQUESTED',
                      actorName: 'Orchestrator Agent',
                      actorRole: 'SYSTEM',
                      note: autoApproved
                        ? `Amount ₹${po.totalAmount} below ₹${state.settings.autoApproveThreshold ?? 20000} with zero finance flags.`
                        : `Routed to ${requiredRole} (${riskLevel} risk${financeFlagged ? ' — escalated by Finance flag' : ''}).`,
                    },
                  ],
                },
              ],
              { session }
            );
            approvalsCreated.push(approval[0]);

            if (autoApproved) {
              po.status = 'APPROVED';
              await po.save({ session });
              await Shipment.updateMany(
                { purchaseOrder: po._id },
                { $set: { authorized: true } },
                { session }
              );
              await Payment.updateOne(
                { purchaseOrder: po._id },
                { $set: { status: 'SCHEDULED' } },
                { session }
              );
              await Inventory.updateOne(
                { _id: po.material },
                { $inc: { incomingPoQty: po.quantity } },
                { session }
              );
            } else {
              await createNotification({
                title: `${requiredRole} Approval Required (${po.poNumber})`,
                message: `PO ${po.poNumber} for ₹${po.totalAmount.toLocaleString('en-IN')} (${riskLevel} risk) awaits ${requiredRole} authorization.`,
                type: financeFlagged ? 'ANOMALY' : 'APPROVAL',
                targetRole: requiredRole,
                orderIdCode: state.orderDoc.orderId,
                link: '/approvals',
              });
            }
          }

          // Update order status strictly following the specification flow
          let nextOrderStatus = 'Ready for Production';
          if (pos.length > 0) {
            nextOrderStatus = anyPendingHumanApproval ? 'Awaiting Approval' : 'Materials Ordered';
          }

          const totalPoAmount = pos.reduce((acc, p) => acc + p.totalAmount, 0);
          const approvalDecisionSummary =
            pos.length === 0
              ? 'No procurement required — all materials available in stock'
              : anyPendingHumanApproval
                ? `${approvalsCreated.filter((a) => a.status === 'PENDING').length} approval(s) pending human sign-off`
                : 'All POs auto-approved under policy threshold';

          const { summary } = await generateManagementSummary({
            orderId: state.orderDoc.orderId,
            customerName: state.orderDoc.customerName,
            productName: state.orderDoc.productName,
            quantity: state.orderDoc.quantity,
            shortageCount: state.inventoryResult.shortages.length,
            poCount: pos.length,
            totalPoAmount,
            shipmentCount: state.transportResult.shipments.length,
            totalFreightCost: state.transportResult.totalFreightCost,
            anomalyCount: state.financeResult.flaggedItems.length,
            operationsStatus: state.operationsResult.operationsStatus,
            slackDays: state.operationsResult.slackDays,
            approvalDecisionSummary,
          });

          state.orderDoc.status = nextOrderStatus;
          state.orderDoc.orchestrationStatus = 'COMPLETED';
          state.orderDoc.lastOrchestratedAt = new Date();
          state.orderDoc.managementSummary = summary;
          state.orderDoc.timeline.push({
            status: nextOrderStatus,
            timestamp: new Date(),
            note: summary,
            actor: 'Orchestrator Agent',
          });
          await state.orderDoc.save({ session });

          return { approvalsCreated, managementSummary: summary };
        })
        .addEdge(START, 'inventory')
        .addEdge('inventory', 'procurement')
        .addEdge('procurement', 'transport')
        .addEdge('transport', 'finance')
        .addEdge('finance', 'operations')
        .addEdge('operations', 'consolidate_and_approve')
        .addEdge('consolidate_and_approve', END);

      const compiled = graph.compile();
      return compiled.invoke({
        orderDoc,
        productDoc,
        settings,
        actorName,
        actorId,
      });
    });

    await completeAgentExecution(orchExecution, {
      currentActivity: `Completed orchestration for ${initialOrder.orderId} -> ${finalResult.orderDoc.status}`,
      outputSummary: {
        orderStatus: finalResult.orderDoc.status,
        approvalsCount: finalResult.approvalsCreated.length,
        operationsStatus: finalResult.operationsResult.operationsStatus,
      },
    });

    await logAgentActivity({
      order: initialOrder,
      orderIdCode: initialOrder.orderId,
      executionId: orchExecution.executionId,
      agentName: 'ORCHESTRATOR',
      action: 'ORCHESTRATION_COMPLETED',
      level: 'SUCCESS',
      detail: `Consolidated all 6 agents for ${initialOrder.orderId}. Status: ${finalResult.orderDoc.status}.`,
      durationMs: orchExecution.durationMs,
    });

    // Emit real-time Socket.IO sync events only after DB transaction & logs succeed
    emitSyncEvent('inventory:updated', { orderId: initialOrder.orderId });
    if (finalResult.inventoryResult?.shortages?.length > 0) {
      emitSyncEvent('inventory:shortage', {
        orderId: initialOrder.orderId,
        shortages: finalResult.inventoryResult.shortages.map((s) => ({
          materialId: s.materialId,
          shortageQty: s.shortageQty,
        })),
      });
    }
    if (finalResult.procurementResult?.purchaseOrders?.length > 0) {
      emitSyncEvent('purchase:created', {
        orderId: initialOrder.orderId,
        poNumbers: finalResult.procurementResult.purchaseOrders.map((p) => p.poNumber),
      });
      emitSyncEvent('procurement:updated', { orderId: initialOrder.orderId });
    }
    if (finalResult.transportResult?.shipments?.length > 0) {
      emitSyncEvent('shipment:updated', { orderId: initialOrder.orderId });
    }
    emitSyncEvent('finance:updated', { orderId: initialOrder.orderId });
    if (finalResult.financeResult?.flaggedItems?.length > 0) {
      emitSyncEvent(
        'finance:anomaly',
        { orderId: initialOrder.orderId, flaggedItems: finalResult.financeResult.flaggedItems },
        { roles: ['ADMIN', 'DIRECTOR', 'MANAGER'] }
      );
    }
    emitSyncEvent('operations:updated', {
      orderId: initialOrder.orderId,
      operationsStatus: finalResult.operationsResult?.operationsStatus,
    });
    for (const apr of finalResult.approvalsCreated || []) {
      if (apr.status === 'PENDING') {
        emitSyncEvent(
          'approval:requested',
          { approvalId: apr.approvalId, amount: apr.amount, requiredRole: apr.requiredRole, orderId: initialOrder.orderId },
          { roles: [apr.requiredRole, 'ADMIN'] }
        );
      }
    }
    emitSyncEvent('order:updated', { orderId: initialOrder.orderId, status: finalResult.orderDoc.status });
    emitSyncEvent('dashboard:updated', { source: 'orchestrator', orderId: initialOrder.orderId });

    return finalResult;
  } catch (err) {
    await Order.updateOne(
      { _id: orderId },
      {
        $set: { orchestrationStatus: 'FAILED', status: 'Error' },
        $push: {
          timeline: {
            status: 'Error',
            timestamp: new Date(),
            note: `Orchestration failed: ${err.message}`,
            actor: 'Orchestrator Agent',
          },
        },
      }
    );
    await failAgentExecution(orchExecution, err);
    await logAgentActivity({
      order: initialOrder,
      orderIdCode: initialOrder.orderId,
      executionId: orchExecution.executionId,
      agentName: 'ORCHESTRATOR',
      action: 'ORCHESTRATION_FAILED',
      level: 'ERROR',
      detail: err.message,
    });
    emitSyncEvent('order:updated', { orderId: initialOrder.orderId, status: 'Error' });
    emitSyncEvent('dashboard:updated', { source: 'orchestrator_error', orderId: initialOrder.orderId });
    throw err;
  }
}
