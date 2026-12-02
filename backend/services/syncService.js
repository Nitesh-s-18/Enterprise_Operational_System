import {
  Order,
  Inventory,
  PurchaseOrder,
  Shipment,
  Vehicle,
  Supplier,
  SupplierQuotation,
  FinancialTransaction,
  Payment,
  ProductionTask,
  Approval,
  Department,
  Setting,
  Product,
} from '../models/index.js';
import { runWithTransaction } from '../config/db.js';
import { computeInventoryMetrics } from '../agents/inventoryAgent.js';
import { rankSupplierQuotes } from '../agents/procurementAgent.js';
import { selectCheapestVehicle } from '../agents/transportAgent.js';
import { evaluateScheduleStatus } from '../agents/operationsAgent.js';
import { computeZScore, optimizeRouteNearestNeighbour } from './statisticsService.js';
import { explainVendorSelection } from './llmService.js';
import { determineApprovalTier } from './policyService.js';
import {
  startAgentExecution,
  completeAgentExecution,
  logAgentActivity,
  createNotification,
} from './auditService.js';
import { emitSyncEvent } from './socketService.js';

/**
 * B. Inventory Changes -> Recalculates active order shortages, updates pending PO quantities,
 * updates reorder alerts, logs Orchestrator re-evaluation, and emits Socket.IO events.
 */
export async function syncAfterInventoryChange(materialId, actorName = 'System') {
  const result = await runWithTransaction(async (session) => {
    const material = await Inventory.findById(materialId).session(session);
    if (!material) throw new Error('Inventory material not found');

    const settings = (await Setting.findOne({ key: 'GLOBAL' }).session(session)) || {};
    const metrics = computeInventoryMetrics(material, settings.safetyStockZ ?? 1.65);

    const activeOrders = await Order.find({
      status: { $in: ['Received', 'Awaiting Approval'] },
      'bomSnapshot.material': material._id,
    }).session(session);

    const impactedOrders = [];
    const updatedPos = [];

    for (const order of activeOrders) {
      let orderChanged = false;
      for (const entry of order.bomSnapshot) {
        if (String(entry.material) !== String(material._id)) continue;

        const freeNow = Math.max(0, material.onHandStock - material.reservedStock);
        const stillNeeded = Math.max(0, entry.requiredQty - entry.reservedQty);

        if (stillNeeded > 0 && freeNow > 0) {
          const extraReserve = Math.min(freeNow, stillNeeded);
          material.reservedStock += extraReserve;
          entry.reservedQty += extraReserve;
          orderChanged = true;
        }

        const newShortage = Math.max(0, entry.requiredQty - entry.reservedQty);
        if (entry.shortageQty !== newShortage) {
          entry.shortageQty = newShortage;
          orderChanged = true;
        }
      }

      if (orderChanged) {
        await order.save({ session });
        impactedOrders.push(order.orderId);

        // Update any still-pending PO for this order + material
        const pendingPo = await PurchaseOrder.findOne({
          order: order._id,
          material: material._id,
          status: { $in: ['DRAFT', 'PENDING_APPROVAL'] },
        }).session(session);

        if (pendingPo) {
          const matchingSnap = order.bomSnapshot.find((b) => String(b.material) === String(material._id));
          if (matchingSnap && matchingSnap.shortageQty === 0) {
            pendingPo.status = 'CANCELLED';
            pendingPo.reason = 'Cancelled automatically after inventory replenishment covered shortage.';
            await pendingPo.save({ session });
            await Approval.updateMany(
              { purchaseOrder: pendingPo._id, status: 'PENDING' },
              { $set: { status: 'AUTO_APPROVED', decisionByName: 'Inventory Sync Policy', decidedAt: new Date() } },
              { session }
            );
            updatedPos.push(pendingPo.poNumber);
          } else if (matchingSnap && matchingSnap.shortageQty !== pendingPo.quantity) {
            pendingPo.quantity = matchingSnap.shortageQty;
            pendingPo.totalAmount = Number((pendingPo.unitPrice * pendingPo.quantity).toFixed(2));
            await pendingPo.save({ session });
            await Approval.updateMany(
              { purchaseOrder: pendingPo._id, status: 'PENDING' },
              { $set: { amount: pendingPo.totalAmount } },
              { session }
            );
            await Payment.updateMany(
              { purchaseOrder: pendingPo._id },
              { $set: { amount: pendingPo.totalAmount } },
              { session }
            );
            updatedPos.push(pendingPo.poNumber);
          }
        }
      }
    }

    await material.save({ session });

    const exec = await startAgentExecution({
      agentName: 'INVENTORY',
      orderIdCode: impactedOrders[0] || 'INVENTORY',
      currentActivity: `Re-evaluated ${material.materialId} stock (${metrics.available} available)`,
      inputSummary: { materialId: material.materialId, actorName },
    });

    await completeAgentExecution(exec, {
      currentActivity: `Inventory sync updated ${impactedOrders.length} active order(s) and ${updatedPos.length} PO(s)`,
      outputSummary: { available: metrics.available, impactedOrders, updatedPos, belowReorder: metrics.belowReorderLevel },
    });

    await logAgentActivity({
      orderIdCode: impactedOrders[0] || 'SYSTEM',
      executionId: exec.executionId,
      agentName: 'ORCHESTRATOR',
      action: 'INVENTORY_REEVALUATION',
      level: metrics.belowReorderLevel ? 'WARN' : 'INFO',
      detail: `Inventory ${material.materialId} updated by ${actorName} (${metrics.available} free). Re-checked ${activeOrders.length} open order(s); adjusted ${updatedPos.length} PO(s).`,
      durationMs: exec.durationMs,
    });

    if (metrics.belowReorderLevel) {
      await createNotification({
        title: `Low Stock Alert: ${material.materialId}`,
        message: `${material.name} available stock (${metrics.available}) is below reorder level (${material.reorderLevel}).`,
        type: 'ALERT',
        targetRole: 'ALL',
        link: '/inventory',
      });
    }

    return { material, metrics, impactedOrders, updatedPos };
  });

  emitSyncEvent('inventory:updated', {
    materialId: result.material.materialId,
    available: result.metrics.available,
    belowReorderLevel: result.metrics.belowReorderLevel,
  });
  if (result.metrics.belowReorderLevel || result.impactedOrders.length > 0) {
    emitSyncEvent('inventory:shortage', {
      materialId: result.material.materialId,
      impactedOrders: result.impactedOrders,
    });
  }
  if (result.updatedPos.length > 0) {
    emitSyncEvent('procurement:updated', { poNumbers: result.updatedPos });
    emitSyncEvent('order:updated', { orderIds: result.impactedOrders });
  }
  emitSyncEvent('dashboard:updated', { source: 'inventory' });

  return result;
}

/**
 * C / D-reject. Re-selects the next-best alternative vendor for a rejected/modification-requested PO,
 * re-plans Transport, re-validates Finance, updates Operations ETA/slack, and creates a new Approval.
 */
export async function reselectAlternativeVendor(poId, actor = { name: 'System', _id: null }) {
  const result = await runWithTransaction(async (session) => {
    const oldPo = await PurchaseOrder.findById(poId)
      .populate('order material supplier')
      .session(session);
    if (!oldPo) throw new Error('Purchase order not found');

    const order = await Order.findById(oldPo.order._id).session(session);
    const product = await Product.findById(order.product).session(session);
    const material = await Inventory.findById(oldPo.material._id).session(session);
    const settings = (await Setting.findOne({ key: 'GLOBAL' }).session(session)) || {
      autoApproveThreshold: 20000,
      directorApproveThreshold: 60000,
      openExposureCap: 500000,
      priceAnomalyPctThreshold: 15,
      zScoreThreshold: 2.0,
    };

    const excluded = [...(oldPo.rejectedSuppliers || []), oldPo.supplier._id];
    const quotes = await SupplierQuotation.find({ material: material._id }).populate('supplier').session(session);
    const ranked = rankSupplierQuotes({
      quotes,
      shortageQty: oldPo.quantity,
      dueDate: order.dueDate,
      productionDays: product?.productionDays || 3,
      excludedSupplierIds: excluded,
    });

    if (!ranked.length) {
      throw new Error('No alternative suppliers remaining for this material');
    }

    const best = ranked[0];
    const { explanation, provider } = await explainVendorSelection({
      materialName: material.name,
      shortageQty: oldPo.quantity,
      selectedVendor: best,
      alternatives: ranked.slice(1),
    });

    // Mark old PO rejected if not already
    if (oldPo.status !== 'REJECTED') {
      oldPo.status = 'REJECTED';
      oldPo.rejectedSuppliers = excluded;
      await oldPo.save({ session });
    }

    const newPoNumber = `PO-${Date.now().toString().slice(-6)}-ALT`;
    const [newPo] = await PurchaseOrder.create(
      [
        {
          poNumber: newPoNumber,
          order: order._id,
          material: material._id,
          supplier: best.supplierId,
          department: oldPo.department,
          quantity: best.orderQty,
          unitPrice: best.unitPrice,
          baselineUnitPrice: material.unitCost,
          totalAmount: Number((best.orderQty * best.unitPrice).toFixed(2)),
          landedCost: best.landedCost,
          leadDays: best.leadDays,
          expectedEta: best.expectedEta,
          weightedScore: best.weightedScore,
          meetsDeadline: best.meetsDeadline,
          status: 'PENDING_APPROVAL',
          reason: `Alternative vendor selected after ${oldPo.poNumber} rejection (score ${best.weightedScore})`,
          llmExplanation: `${explanation} [${provider}]`,
          rejectedSuppliers: excluded,
          rankedAlternatives: ranked,
        },
      ],
      { session }
    );

    // Re-plan Transport
    const vehicles = await Vehicle.find({}).session(session);
    const supplierDoc = await Supplier.findById(best.supplierId).session(session);
    const weightKg = Math.max(1, Number((newPo.quantity * (material.weightKg || 0.5)).toFixed(2)));
    const distanceKm = supplierDoc?.distanceKm || 250;
    const choice = selectCheapestVehicle({ vehicles, totalWeightKg: weightKg, distanceKm });
    const pickupDate = new Date(newPo.expectedEta);
    const arrivalDate = new Date(pickupDate.getTime() + Math.max(1, Math.ceil(distanceKm / 450)) * 86400000);
    const routePlan = optimizeRouteNearestNeighbour(
      { city: supplierDoc?.city || 'Origin', distanceKm },
      [{ city: 'Bengaluru Plant', distanceKm: 0 }]
    );

    const [shipment] = await Shipment.create(
      [
        {
          shipmentId: `SHP-${Date.now().toString().slice(-6)}-ALT`,
          order: order._id,
          purchaseOrder: newPo._id,
          vehicle: choice.vehicle._id,
          originCity: supplierDoc?.city || 'Supplier Hub',
          destinationCity: 'Bengaluru Plant',
          distanceKm,
          totalWeightKg: weightKg,
          trips: choice.trips,
          freightCost: choice.freightCost,
          capacityUtilisationPct: choice.capacityUtilisationPct,
          scheduledPickupDate: pickupDate,
          estimatedArrivalDate: arrivalDate,
          routeStops: routePlan.orderedStops,
          authorized: false,
          status: 'PLANNED',
        },
      ],
      { session }
    );

    // Finance re-validation
    const pctAbove = material.unitCost > 0 ? ((newPo.unitPrice - material.unitCost) / material.unitCost) * 100 : 0;
    const zScore = computeZScore(newPo.unitPrice, quotes.map((q) => q.unitPrice));
    const reasons = [];
    if (pctAbove > (settings.priceAnomalyPctThreshold ?? 15)) {
      reasons.push(`Unit price ₹${newPo.unitPrice} is ${pctAbove.toFixed(1)}% above baseline ₹${material.unitCost}`);
    }
    if (Math.abs(zScore) > (settings.zScoreThreshold ?? 2.0)) {
      reasons.push(`Price Z-score ${zScore} exceeds ±${settings.zScoreThreshold ?? 2.0}`);
    }
    const financeFlagged = reasons.length > 0;

    await FinancialTransaction.create(
      [
        {
          txId: `TX-${Date.now().toString().slice(-6)}-ALT`,
          order: order._id,
          purchaseOrder: newPo._id,
          department: newPo.department,
          type: 'PO_COMMITMENT',
          amount: newPo.totalAmount,
          baselineAmount: Number((material.unitCost * newPo.quantity).toFixed(2)),
          invoiceNumber: `INV-${newPo.poNumber}`,
          zScore,
          isFlagged: financeFlagged,
          flagReasons: reasons,
          groundTruthAnomaly: financeFlagged,
          status: financeFlagged ? 'FLAGGED' : 'VALIDATED',
        },
      ],
      { session }
    );

    await Payment.create(
      [
        {
          paymentId: `PAY-${Date.now().toString().slice(-6)}-ALT`,
          purchaseOrder: newPo._id,
          order: order._id,
          supplier: best.supplierId,
          amount: newPo.totalAmount,
          dueDate: new Date(new Date(newPo.expectedEta).getTime() + 30 * 86400000),
          status: 'ON_HOLD',
          flags: reasons,
        },
      ],
      { session }
    );

    // Approval tier
    const { riskLevel, requiredRole } = determineApprovalTier({
      amount: newPo.totalAmount,
      financeFlagged,
      settings,
    });
    const autoApproved = requiredRole === 'AUTO';
    const [approval] = await Approval.create(
      [
        {
          approvalId: `APR-${Date.now().toString().slice(-6)}-ALT`,
          order: order._id,
          purchaseOrder: newPo._id,
          type: financeFlagged ? 'HIGH_RISK_FINANCE' : 'PURCHASE_ORDER',
          amount: newPo.totalAmount,
          riskLevel,
          requiredRole,
          status: autoApproved ? 'AUTO_APPROVED' : 'PENDING',
          financeFlagged,
          flagSummary: reasons,
          requestedBy: actor._id || null,
          requestedByName: actor.name || 'Procurement Agent',
          decisionByName: autoApproved ? 'Policy Auto-Approval' : null,
          decidedAt: autoApproved ? new Date() : null,
          history: [
            {
              action: autoApproved ? 'AUTO_APPROVED' : 'REQUESTED',
              actorName: 'Procurement Agent',
              actorRole: 'SYSTEM',
              note: `Alternative supplier ${best.supplierName} proposed after ${oldPo.poNumber} rejection.`,
            },
          ],
        },
      ],
      { session }
    );

    if (autoApproved) {
      newPo.status = 'APPROVED';
      await newPo.save({ session });
      shipment.authorized = true;
      await shipment.save({ session });
    }

    // Update Operations slack & blockers
    const sched = evaluateScheduleStatus({
      latestEta: arrivalDate,
      productionDays: product?.productionDays || 3,
      dueDate: order.dueDate,
    });
    order.operationsStatus = sched.status;
    order.slackDays = sched.slackDays;
    order.estimatedCompletionDate = sched.completionDate;
    order.status = autoApproved ? 'Materials Ordered' : 'Awaiting Approval';
    order.timeline.push({
      status: order.status,
      timestamp: new Date(),
      note: `Alternative PO ${newPo.poNumber} drafted for ${best.supplierName}`,
      actor: actor.name || 'Procurement Agent',
    });
    await order.save({ session });

    await ProductionTask.updateMany(
      { order: order._id },
      {
        $set: {
          status: autoApproved ? 'PENDING' : 'BLOCKED',
          blockers: autoApproved ? [] : [`Alternative PO ${newPo.poNumber} awaiting ${requiredRole} approval`],
        },
      },
      { session }
    );

    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      agentName: 'PROCUREMENT',
      action: 'ALTERNATIVE_VENDOR_SELECTED',
      level: 'SUCCESS',
      detail: `Switched rejected ${oldPo.poNumber} to ${newPo.poNumber} (${best.supplierName}, ₹${newPo.totalAmount.toLocaleString('en-IN')}).`,
    });

    return { newPo, shipment, approval, order, financeFlagged };
  });

  emitSyncEvent('purchase:created', { purchaseOrder: result.newPo });
  emitSyncEvent('procurement:updated', { orderId: result.order.orderId });
  emitSyncEvent('shipment:updated', { shipment: result.shipment });
  emitSyncEvent('finance:updated', { orderId: result.order.orderId });
  if (result.financeFlagged) {
    emitSyncEvent('finance:anomaly', { poNumber: result.newPo.poNumber }, { roles: ['ADMIN', 'DIRECTOR', 'MANAGER'] });
  }
  emitSyncEvent('operations:updated', { orderId: result.order.orderId });
  if (result.approval.status === 'PENDING') {
    emitSyncEvent('approval:requested', { approval: result.approval }, { roles: [result.approval.requiredRole, 'ADMIN'] });
  }
  emitSyncEvent('order:updated', { order: result.order });
  emitSyncEvent('dashboard:updated', { source: 'procurement' });

  return result;
}

/**
 * E. Transportation Changes -> Enforces authorization, updates PO/Inventory/Finance/Operations/Order.
 * Strictly prevents stock from being counted as received before actual DELIVERED confirmation.
 */
export async function syncAfterShipmentStatusChange(shipmentId, nextStatus, { delayDays = 0, actorName = 'System' } = {}) {
  const result = await runWithTransaction(async (session) => {
    const shipment = await Shipment.findById(shipmentId).session(session);
    if (!shipment) throw new Error('Shipment not found');

    if (shipment.status === 'DELIVERED' && nextStatus === 'DELIVERED') {
      const conflictErr = new Error(`Shipment ${shipment.shipmentId} is already DELIVERED (duplicate receipt blocked).`);
      conflictErr.statusCode = 409;
      throw conflictErr;
    }

    const order = await Order.findById(shipment.order).session(session);
    const product = order ? await Product.findById(order.product).session(session) : null;
    const po = shipment.purchaseOrder ? await PurchaseOrder.findById(shipment.purchaseOrder).session(session) : null;

    // Authorization check: cannot dispatch/transit/deliver a shipment whose PO is unapproved or rejected
    if (['DISPATCHED', 'IN_TRANSIT', 'DELIVERED'].includes(nextStatus) && po) {
      if (!['APPROVED', 'ORDERED', 'IN_TRANSIT', 'RECEIVED'].includes(po.status)) {
        const authErr = new Error(
          `Authorization required: cannot set shipment ${shipment.shipmentId} to ${nextStatus} while linked PO ${po.poNumber} is ${po.status}.`
        );
        authErr.statusCode = 409;
        throw authErr;
      }
    }

    shipment.status = nextStatus;
    if (delayDays > 0) {
      shipment.estimatedArrivalDate = new Date(shipment.estimatedArrivalDate.getTime() + delayDays * 86400000);
    }

    const exec = await startAgentExecution({
      order,
      orderIdCode: order?.orderId || 'TRANSPORT',
      agentName: 'TRANSPORT',
      currentActivity: `Updating shipment ${shipment.shipmentId} -> ${nextStatus}`,
    });

    if (nextStatus === 'DISPATCHED' || nextStatus === 'IN_TRANSIT') {
      shipment.authorized = true;
      await shipment.save({ session });

      if (po && po.status !== 'RECEIVED') {
        po.status = 'IN_TRANSIT';
        await po.save({ session });
      }

      if (order) {
        await ProductionTask.updateMany(
          { order: order._id, status: { $ne: 'COMPLETED' } },
          {
            $set: {
              status: 'BLOCKED',
              blockers: [`Shipment ${shipment.shipmentId} in transit (ETA ${shipment.estimatedArrivalDate.toLocaleDateString()})`],
            },
          },
          { session }
        );
      }

      await logAgentActivity({
        order,
        orderIdCode: order?.orderId || 'SYSTEM',
        executionId: exec.executionId,
        agentName: 'TRANSPORT',
        action: `SHIPMENT_${nextStatus}`,
        level: 'INFO',
        detail: `Shipment ${shipment.shipmentId} marked ${nextStatus} by ${actorName}. Linked PO updated to IN_TRANSIT.`,
      });
    } else if (nextStatus === 'DELAYED') {
      await shipment.save({ session });
      if (order) {
        const sched = evaluateScheduleStatus({
          latestEta: shipment.estimatedArrivalDate,
          productionDays: product?.productionDays || 3,
          dueDate: order.dueDate,
        });
        order.operationsStatus = sched.status;
        order.slackDays = sched.slackDays;
        order.estimatedCompletionDate = sched.completionDate;
        await order.save({ session });

        await ProductionTask.updateMany(
          { order: order._id, status: { $ne: 'COMPLETED' } },
          {
            $set: {
              status: 'BLOCKED',
              blockers: [`Transit delay on ${shipment.shipmentId} (+${delayDays}d)`],
            },
          },
          { session }
        );

        await createNotification({
          title: `Shipment Delayed: ${shipment.shipmentId}`,
          message: `${order.orderId} operations status is now ${sched.status} (${sched.slackDays}d slack).`,
          type: 'DELAY',
          targetRole: 'ALL',
          orderIdCode: order.orderId,
          link: '/operations',
        });
      }

      await logAgentActivity({
        order,
        orderIdCode: order?.orderId || 'SYSTEM',
        executionId: exec.executionId,
        agentName: 'TRANSPORT',
        action: 'SHIPMENT_DELAYED',
        level: 'WARN',
        detail: `Shipment ${shipment.shipmentId} delayed (+${delayDays}d). Operations schedule recalculated.`,
      });
    } else if (nextStatus === 'DELIVERED') {
      shipment.deliveredAt = new Date();
      shipment.authorized = true;
      await shipment.save({ session });

      if (po) {
        po.status = 'RECEIVED';
        po.goodsReceiptVerified = true;
        await po.save({ session });

        await FinancialTransaction.updateMany(
          { purchaseOrder: po._id },
          { $set: { threeWayMatchStatus: 'MATCHED' } },
          { session }
        );

        const material = await Inventory.findById(po.material).session(session);
        if (material) {
          material.onHandStock += po.quantity;
          material.incomingPoQty = Math.max(0, material.incomingPoQty - po.quantity);
          material.recentStockChanges = [...(material.recentStockChanges || []).slice(-9), po.quantity];

          // Reserve newly delivered stock for the linked order's recorded BOM shortage
          if (order) {
            for (const entry of order.bomSnapshot) {
              if (String(entry.material) === String(material._id) && entry.shortageQty > 0) {
                const toReserve = Math.min(entry.shortageQty, Math.max(0, material.onHandStock - material.reservedStock));
                material.reservedStock += toReserve;
                entry.reservedQty += toReserve;
                entry.shortageQty = Math.max(0, entry.requiredQty - entry.reservedQty);
              }
            }
          }
          await material.save({ session });
        }
      }

      // Check if ALL POs for this order are now RECEIVED -> unlock Ready for Production
      let allReceived = true;
      if (order) {
        const openPos = await PurchaseOrder.countDocuments({
          order: order._id,
          status: { $nin: ['RECEIVED', 'REJECTED', 'CANCELLED'] },
        }).session(session);
        allReceived = openPos === 0;

        if (allReceived && ['Materials Ordered', 'Awaiting Approval'].includes(order.status)) {
          order.status = 'Ready for Production';
          const sched = evaluateScheduleStatus({
            latestEta: new Date(),
            productionDays: product?.productionDays || 3,
            dueDate: order.dueDate,
          });
          order.operationsStatus = sched.status;
          order.slackDays = sched.slackDays;
          order.estimatedCompletionDate = sched.completionDate;
          order.timeline.push({
            status: 'Ready for Production',
            timestamp: new Date(),
            note: `All materials delivered (${shipment.shipmentId}); inventory updated and production unlocked.`,
            actor: actorName,
          });

          await ProductionTask.updateMany(
            { order: order._id, status: 'BLOCKED' },
            { $set: { status: 'PENDING', blockers: [] } },
            { session }
          );
        }
        await order.save({ session });
      }

      await logAgentActivity({
        order,
        orderIdCode: order?.orderId || 'SYSTEM',
        executionId: exec.executionId,
        agentName: 'INVENTORY',
        action: 'GOODS_RECEIVED',
        level: 'SUCCESS',
        detail: `Confirmed delivery of ${shipment.shipmentId}; updated on-hand inventory and cleared shortage.`,
      });
    } else {
      await shipment.save({ session });
    }

    await completeAgentExecution(exec, {
      currentActivity: `Shipment ${shipment.shipmentId} updated to ${nextStatus}`,
      outputSummary: { shipmentId: shipment.shipmentId, status: nextStatus },
    });

    return { shipment, order, po };
  });

  emitSyncEvent('shipment:updated', { shipment: result.shipment });
  emitSyncEvent('procurement:updated', { poNumber: result.po?.poNumber });
  if (nextStatus === 'DELIVERED') {
    emitSyncEvent('inventory:updated', { orderId: result.order?.orderId });
    emitSyncEvent('finance:updated', { orderId: result.order?.orderId });
  }
  if (result.order) {
    emitSyncEvent('order:updated', { order: result.order });
  }
  emitSyncEvent('operations:updated', { orderId: result.order?.orderId });
  emitSyncEvent('dashboard:updated', { source: 'transport' });

  return result;
}
