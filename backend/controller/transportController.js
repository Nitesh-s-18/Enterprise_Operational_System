import { Vehicle, Shipment } from '../models/index.js';
import { selectCheapestVehicle } from '../agents/transportAgent.js';
import { optimizeRouteNearestNeighbour } from '../services/statisticsService.js';
import { syncAfterShipmentStatusChange } from '../services/syncService.js';

export async function listTransportData(req, res, next) {
  try {
    const [vehicles, shipments] = await Promise.all([
      Vehicle.find({}).sort({ costPerKm: 1 }),
      Shipment.find({}).populate('order purchaseOrder vehicle').sort({ createdAt: -1 }),
    ]);
    res.json({ vehicles, shipments });
  } catch (err) {
    next(err);
  }
}

export async function simulateVehicleAllocation(req, res, next) {
  try {
    const { totalWeightKg = 500, distanceKm = 350 } = req.body;
    const vehicles = await Vehicle.find({});
    const recommendation = selectCheapestVehicle({
      vehicles,
      totalWeightKg: Number(totalWeightKg),
      distanceKm: Number(distanceKm),
    });
    const route = optimizeRouteNearestNeighbour(
      { city: 'Origin Hub', distanceKm: Number(distanceKm) },
      [
        { city: 'Regional Cross-Dock', distanceKm: Number(distanceKm) * 0.4 },
        { city: 'Bengaluru Plant', distanceKm: 0 },
      ]
    );
    res.json({ recommendation, route });
  } catch (err) {
    next(err);
  }
}

export async function updateShipmentStatus(req, res, next) {
  try {
    const { status, delayDays } = req.validatedBody;
    const syncRes = await syncAfterShipmentStatusChange(req.params.id, status, {
      delayDays,
      actorName: req.user?.name || 'Manager',
    });
    res.json({ shipment: syncRes.shipment, order: syncRes.order, po: syncRes.po });
  } catch (err) {
    next(err);
  }
}
