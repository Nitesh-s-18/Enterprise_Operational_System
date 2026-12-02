import mongoose from 'mongoose';

const supplierSchema = new mongoose.Schema(
  {
    supplierCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true, index: true },
    city: { type: String, required: true },
    distanceKm: { type: Number, required: true, min: 1 },
    rating: { type: Number, required: true, min: 1, max: 5 },
    pastOrdersTotal: { type: Number, default: 20, min: 1 },
    pastOrdersOnTime: { type: Number, default: 18, min: 0 },
    leadTimeHistoryDays: { type: [Number], default: [] },
    paymentTerms: { type: String, default: 'Net 30' },
    contactEmail: { type: String, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

supplierSchema.virtual('onTimeRate').get(function () {
  if (!this.pastOrdersTotal) return 1;
  return Number((this.pastOrdersOnTime / this.pastOrdersTotal).toFixed(3));
});

supplierSchema.set('toJSON', { virtuals: true });
supplierSchema.set('toObject', { virtuals: true });

export const Supplier = mongoose.model('Supplier', supplierSchema);
