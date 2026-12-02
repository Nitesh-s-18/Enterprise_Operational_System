import mongoose from 'mongoose';

const poSchema = new mongoose.Schema(
  {
    poNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    material: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory', required: true },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    baselineUnitPrice: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    landedCost: { type: Number, default: 0 },
    leadDays: { type: Number, required: true, min: 1 },
    expectedEta: { type: Date, required: true },
    weightedScore: { type: Number, default: 0 },
    meetsDeadline: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'ORDERED', 'IN_TRANSIT', 'RECEIVED', 'REJECTED', 'CANCELLED'],
      default: 'DRAFT',
      index: true,
    },
    reason: { type: String, default: '' },
    llmExplanation: { type: String, default: '' },
    rejectedSuppliers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' }],
    rankedAlternatives: { type: [mongoose.Schema.Types.Mixed], default: [] },
    goodsReceiptVerified: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const PurchaseOrder = mongoose.model('PurchaseOrder', poSchema);
