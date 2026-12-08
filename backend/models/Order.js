import mongoose from 'mongoose';

const timelineEventSchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    note: { type: String, default: '' },
    actor: { type: String, default: 'System' },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    customerName: { type: String, required: true, trim: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    dueDate: { type: Date, required: true, index: true },
    promisedDeliveryDate: { type: Date },
    priority: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      default: 'MEDIUM',
      index: true,
    },
    status: {
      type: String,
      enum: [
        'Received',
        'Awaiting Approval',
        'Materials Ordered',
        'Ready for Production',
        'In Production',
        'Completed',
        'Error',
        'Cancelled',
      ],
      default: 'Received',
      index: true,
    },
    dedupeKey: { type: String, index: true },
    sourceType: { type: String, enum: ['MANUAL', 'NL_GROQ', 'NL_GEMINI', 'NL_FALLBACK', 'SEED'], default: 'MANUAL' },
    rawPrompt: { type: String, default: '' },
    totalOrderValue: { type: Number, default: 0 },
    orchestrationStatus: {
      type: String,
      enum: ['PENDING', 'RUNNING', 'COMPLETED', 'FAILED'],
      default: 'PENDING',
    },
    lastOrchestratedAt: { type: Date },
    bomSnapshot: [
      {
        material: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory' },
        materialId: String,
        materialName: String,
        requiredQty: Number,
        reservedQty: Number,
        shortageQty: Number,
      },
    ],
    operationsStatus: {
      type: String,
      enum: ['ON_TRACK', 'AT_RISK', 'DELAYED', 'PENDING'],
      default: 'PENDING',
    },
    slackDays: { type: Number, default: null },
    estimatedCompletionDate: { type: Date, default: null },
    managementSummary: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    timeline: { type: [timelineEventSchema], default: [] },
  },
  { timestamps: true }
);

orderSchema.index({ customer: 1, product: 1, status: 1 });

export const Order = mongoose.model('Order', orderSchema);
