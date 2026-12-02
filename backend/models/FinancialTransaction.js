import mongoose from 'mongoose';

const financialTxSchema = new mongoose.Schema(
  {
    txId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', index: true },
    purchaseOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', index: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
    type: { type: String, enum: ['PO_COMMITMENT', 'FREIGHT', 'INVOICE', 'PAYMENT', 'ADJUSTMENT'], required: true },
    amount: { type: Number, required: true, min: 0 },
    baselineAmount: { type: Number, default: 0 },
    invoiceNumber: { type: String, trim: true, index: true },
    zScore: { type: Number, default: 0 },
    isFlagged: { type: Boolean, default: false, index: true },
    flagReasons: { type: [String], default: [] },
    groundTruthAnomaly: { type: Boolean, default: false },
    threeWayMatchStatus: {
      type: String,
      enum: ['MATCHED', 'PENDING', 'MISMATCH'],
      default: 'PENDING',
    },
    status: {
      type: String,
      enum: ['PENDING', 'VALIDATED', 'FLAGGED', 'SETTLED', 'REJECTED'],
      default: 'PENDING',
    },
  },
  { timestamps: true }
);

export const FinancialTransaction = mongoose.model('FinancialTransaction', financialTxSchema);
