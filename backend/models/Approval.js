import mongoose from 'mongoose';

const approvalHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    note: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const approvalSchema = new mongoose.Schema(
  {
    approvalId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    purchaseOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', index: true },
    type: {
      type: String,
      enum: ['PURCHASE_ORDER', 'HIGH_RISK_FINANCE', 'ORDER_EXPEDITE'],
      default: 'PURCHASE_ORDER',
    },
    amount: { type: Number, required: true, min: 0 },
    riskLevel: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      required: true,
      index: true,
    },
    requiredRole: {
      type: String,
      enum: ['AUTO', 'MANAGER', 'DIRECTOR', 'ADMIN'],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['PENDING', 'AUTO_APPROVED', 'APPROVED', 'REJECTED', 'MODIFICATION_REQUESTED'],
      default: 'PENDING',
      index: true,
    },
    financeFlagged: { type: Boolean, default: false },
    flagSummary: { type: [String], default: [] },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    requestedByName: { type: String, default: 'Orchestrator Agent' },
    decisionBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    decisionByName: { type: String, default: null },
    decidedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: '' },
    modificationNotes: { type: String, default: '' },
    deadline: { type: Date },
    history: { type: [approvalHistorySchema], default: [] },
  },
  { timestamps: true }
);

export const Approval = mongoose.model('Approval', approvalSchema);
