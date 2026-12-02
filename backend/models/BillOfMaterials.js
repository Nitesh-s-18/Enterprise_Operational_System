import mongoose from 'mongoose';

const bomItemSchema = new mongoose.Schema(
  {
    material: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory', required: true },
    materialCode: { type: String, required: true },
    quantityPerUnit: { type: Number, required: true, min: 0.001 },
  },
  { _id: false }
);

const bomSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, unique: true },
    version: { type: String, default: 'v1.0' },
    items: { type: [bomItemSchema], validate: [(v) => v.length > 0, 'BOM must have at least one item'] },
  },
  { timestamps: true }
);

export const BillOfMaterials = mongoose.model('BillOfMaterials', bomSchema);
