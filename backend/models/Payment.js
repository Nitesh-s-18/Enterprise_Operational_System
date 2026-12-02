import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    paymentId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    purchaseOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true, index: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', index: true },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
    amount: { type: Number, required: true, min: 0 },
    dueDate: { type: Date, required: true, index: true },
    paidDate: { type: Date, default: null },
    earlyPaymentDiscountPct: { type: Number, default: 2 },
    earlyDiscountDeadline: { type: Date },
    status: {
      type: String,
      enum: ['UNPAID', 'SCHEDULED', 'PAID', 'OVERDUE', 'ON_HOLD'],
      default: 'SCHEDULED',
      index: true,
    },
    flags: { type: [String], default: [] },
  },
  { timestamps: true }
);

export const Payment = mongoose.model('Payment', paymentSchema);
