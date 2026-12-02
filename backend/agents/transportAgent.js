import { Vehicle, Shipment, Supplier, Inventory } from '../models/index.js';
import { optimizeRouteNearestNeighbour } from '../services/statisticsService.js';
import { startAgentExecution, completeAgentExecution, failAgentExecution, logAgentActivity } from '../services/auditService.js';

/**
 * Pure JS Transport Allocation Calculation:
 * - Trips = Ceil(weight / capacity)
 * - Freight cost = distance * rate * trips
 * - Choose cheapest vehicle that fits the load (lowest total freight cost)
 */
export function selectCheapestVehicle({ vehicles = [], totalWeightKg, distanceKm }) {
  const availableVehicles = vehicles.filter((v) => v.availabilityStatus === 'AVAILABLE');
  const pool = availableVehicles.length ? availableVehicles : vehicles;
  if (!pool.length) return null;

  const evaluated = pool.map((v) => {
    const trips = Math.max(1, Math.ceil(totalWeightKg / v.capacityKg));
    const freightCost = Number((distanceKm * v.costPerKm * trips).toFixed(2));
    const capacityUtilisationPct = Number(((totalWeightKg / (v.capacityKg * trips)) * 100).toFixed(1));
    const fitsSingleTrip = totalWeightKg <= v.capacityKg;
    return {
      vehicle: v,
      trips,
      freightCost,
      capacityUtilisationPct,
      fitsSingleTrip,
    };
  });

  // Prefer cheapest total freight cost; tie-break by single-trip fit then utilisation
  evaluated.sort((a, b) => {
    if (a.freightCost !== b.freightCost) return a.freightCost - b.freightCost;
    if (a.fitsSingleTrip !== b.fitsSingleTrip) return a.fitsSingleTrip ? -1 : 1;
    return b.capacityUtilisationPct - a.capacityUtilisationPct;
  });

  return evaluated[0];
}

export async function runTransportAgent({ order, product, purchaseOrders = [], session = null }) {
  const execution = await startAgentExecution({
    order,
    orderIdCode: order.orderId,
    agentName: 'TRANSPORT',
    currentActivity: `Allocating vehicles and calculating freight for ${order.orderId}`,
    inputSummary: { poCount: purchaseOrders.length },
  });

  try {
    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'TRANSPORT',
      action: 'SHIPMENT_PLANNING_STARTED',
      level: 'INFO',
      detail: `Planning inbound/outbound vehicle allocation for ${order.orderId}.`,
    });

    const vehicles = await Vehicle.find({}).session(session);
    if (!vehicles.length) {
      throw new Error('No vehicles registered in fleet');
    }

    const shipments = [];
    const routeNodes = [];

    if (purchaseOrders.length > 0) {
      for (let i = 0; i < purchaseOrders.length; i++) {
        const po = purchaseOrders[i];
        const supplier = await Supplier.findById(po.supplier).session(session);
        const material = await Inventory.findById(po.material).session(session);
        const weightKg = Math.max(1, Number((po.quantity * (material?.weightKg || 0.5)).toFixed(2)));
        const distanceKm = supplier?.distanceKm || 250;

        const choice = selectCheapestVehicle({ vehicles, totalWeightKg: weightKg, distanceKm });
        const pickupDate = new Date(po.expectedEta);
        const transitDays = Math.max(1, Math.ceil(distanceKm / 450));
        const arrivalDate = new Date(pickupDate.getTime() + transitDays * 86400000);

        routeNodes.push({ city: supplier?.city || 'Supplier Hub', distanceKm });

        const routePlan = optimizeRouteNearestNeighbour(
          { city: supplier?.city || 'Origin', distanceKm },
          [{ city: 'Bengaluru Plant', distanceKm: 0 }]
        );

        const shp = await Shipment.create(
          [
            {
              shipmentId: `SHP-${Date.now().toString().slice(-6)}-${i + 1}`,
              order: order._id,
              purchaseOrder: po._id,
              vehicle: choice.vehicle._id,
              originCity: supplier?.city || 'Supplier Hub',
              destinationCity: 'Bengaluru Plant',
              distanceKm,
              totalWeightKg: weightKg,
              trips: choice.trips,
              freightCost: choice.freightCost,
              capacityUtilisationPct: choice.capacityUtilisationPct,
              scheduledPickupDate: pickupDate,
              estimatedArrivalDate: arrivalDate,
              routeStops: routePlan.orderedStops,
              status: 'PLANNED',
            },
          ],
          { session }
        );
        shipments.push(shp[0]);
      }
    } else {
      // Outbound finished goods delivery plan when no inbound POs are required
      const totalWeightKg = Math.max(1, Number((order.quantity * (product.unitWeightKg || 2)).toFixed(2)));
      const distanceKm = 180;
      const choice = selectCheapestVehicle({ vehicles, totalWeightKg, distanceKm });
      const pickupDate = new Date(Date.now() + (product.productionDays || 3) * 86400000);
      const arrivalDate = new Date(pickupDate.getTime() + 1 * 86400000);

      const shp = await Shipment.create(
        [
          {
            shipmentId: `SHP-${Date.now().toString().slice(-6)}-OUT`,
            order: order._id,
            vehicle: choice.vehicle._id,
            originCity: 'Bengaluru Plant',
            destinationCity: 'Customer Hub',
            distanceKm,
            totalWeightKg,
            trips: choice.trips,
            freightCost: choice.freightCost,
            capacityUtilisationPct: choice.capacityUtilisationPct,
            scheduledPickupDate: pickupDate,
            estimatedArrivalDate: arrivalDate,
            routeStops: ['Bengaluru Plant', 'Customer Hub'],
            status: 'PLANNED',
          },
        ],
        { session }
      );
      shipments.push(shp[0]);
    }

    const totalFreightCost = shipments.reduce((acc, s) => acc + s.freightCost, 0);

    await completeAgentExecution(execution, {
      currentActivity: `Planned ${shipments.length} shipment(s) — total freight ₹${totalFreightCost.toLocaleString('en-IN')}`,
      outputSummary: {
        shipmentCount: shipments.length,
        totalFreightCost,
        shipments: shipments.map((s) => ({
          shipmentId: s.shipmentId,
          trips: s.trips,
          freightCost: s.freightCost,
          estimatedArrivalDate: s.estimatedArrivalDate,
        })),
      },
    });

    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'TRANSPORT',
      action: 'SHIPMENT_PLANNED',
      level: 'SUCCESS',
      detail: `Allocated vehicles for ${shipments.length} shipment(s); total freight ₹${totalFreightCost.toLocaleString('en-IN')}.`,
      durationMs: execution.durationMs,
    });

    return { execution, shipments, totalFreightCost };
  } catch (err) {
    await failAgentExecution(execution, err);
    await logAgentActivity({
      order,
      orderIdCode: order.orderId,
      executionId: execution.executionId,
      agentName: 'TRANSPORT',
      action: 'TRANSPORT_ERROR',
      level: 'ERROR',
      detail: err.message,
    });
    throw err;
  }
}
