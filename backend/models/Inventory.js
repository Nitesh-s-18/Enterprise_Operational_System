import mongoose from 'mongoose';

const inventorySchema = new mongoose.Schema(
  {
    materialId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true, index: true },
    category: { type: String, required: true, trim: true },
    unit: { type: String, default: 'pcs' },
    onHandStock: { type: Number, required: true, min: 0 },
    reservedStock: { type: Number, required: true, min: 0, default: 0 },
    reorderLevel: { type: Number, required: true, min: 0 },
    unitCost: { type: Number, required: true, min: 0 },
    weightKg: { type: Number, required: true, min: 0.01, default: 0.5 },
    storageLocation: { type: String, default: 'WH-A1' },
    expiryDate: { type: Date, default: null },
    leadTimeDays: { type: Number, default: 4, min: 1 },
    dailyUsageAvg: { type: Number, default: 20, min: 0 },
    demandVariability: { type: Number, default: 5, min: 0 },
    orderCost: { type: Number, default: 1200, min: 0 },
    holdingCost: { type: Number, default: 45, min: 0.01 },
    incomingPoQty: { type: Number, default: 0, min: 0 },
    monthlyConsumptionHistory: { type: [Number], default: [] },
    recentStockChanges: { type: [Number], default: [] },
  },
  { timestamps: true }
);

inventorySchema.virtual('availableStock').get(function () {
  return Math.max(0, this.onHandStock - this.reservedStock);
});

inventorySchema.set('toJSON', { virtuals: true });
inventorySchema.set('toObject', { virtuals: true });

export const Inventory = mongoose.model('Inventory', inventorySchema);
