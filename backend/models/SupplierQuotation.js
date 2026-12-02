import mongoose from 'mongoose';

const quotationSchema = new mongoose.Schema(
  {
    quoteId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    material: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory', required: true, index: true },
    unitPrice: { type: Number, required: true, min: 0 },
    leadDays: { type: Number, required: true, min: 1 },
    moq: { type: Number, default: 10, min: 1 },
    paymentTerms: { type: String, default: 'Net 30' },
    validUntil: { type: Date, required: true },
    taxRatePct: { type: Number, default: 18 },
  },
  { timestamps: true }
);

quotationSchema.index({ material: 1, supplier: 1 });

export const SupplierQuotation = mongoose.model('SupplierQuotation', quotationSchema);
