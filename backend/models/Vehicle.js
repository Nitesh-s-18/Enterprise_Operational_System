import mongoose from 'mongoose';

const vehicleSchema = new mongoose.Schema(
  {
    vehicleId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ['VAN', 'LIGHT_TRUCK', 'HEAVY_TRUCK', 'CONTAINER'], required: true },
    capacityKg: { type: Number, required: true, min: 1 },
    costPerKm: { type: Number, required: true, min: 1 },
    availabilityStatus: {
      type: String,
      enum: ['AVAILABLE', 'IN_TRANSIT', 'MAINTENANCE'],
      default: 'AVAILABLE',
      index: true,
    },
    driverName: { type: String, default: 'Assigned Driver' },
    deliveryWindow: { type: String, default: '08:00 - 20:00' },
  },
  { timestamps: true }
);

export const Vehicle = mongoose.model('Vehicle', vehicleSchema);
