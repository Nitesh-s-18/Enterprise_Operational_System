import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true, index: true },
    aliases: [{ type: String, trim: true }],
    category: { type: String, required: true, trim: true },
    unitPrice: { type: Number, required: true, min: 0 },
    productionDays: { type: Number, required: true, min: 1, default: 3 },
    unitWeightKg: { type: Number, required: true, min: 0.1, default: 2.5 },
    description: { type: String, default: '' },
  },
  { timestamps: true }
);

export const Product = mongoose.model('Product', productSchema);
