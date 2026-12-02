import mongoose from 'mongoose';

const shipmentSchema = new mongoose.Schema(
  {
    shipmentId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    purchaseOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder' },
    vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true },
    originCity: { type: String, required: true },
    destinationCity: { type: String, default: 'Bengaluru Plant' },
    distanceKm: { type: Number, required: true, min: 1 },
    totalWeightKg: { type: Number, required: true, min: 0.1 },
    trips: { type: Number, required: true, min: 1 },
    freightCost: { type: Number, required: true, min: 0 },
    capacityUtilisationPct: { type: Number, default: 0 },
    scheduledPickupDate: { type: Date, required: true },
    estimatedArrivalDate: { type: Date, required: true },
    routeStops: { type: [String], default: [] },
    consolidatedWith: { type: [String], default: [] },
    authorized: { type: Boolean, default: false },
    deliveredAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ['PLANNED', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'DELAYED'],
      default: 'PLANNED',
      index: true,
    },
  },
  { timestamps: true }
);

export const Shipment = mongoose.model('Shipment', shipmentSchema);
