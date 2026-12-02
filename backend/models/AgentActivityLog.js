import mongoose from 'mongoose';

const agentActivityLogSchema = new mongoose.Schema(
  {
    timestamp: { type: Date, default: Date.now, index: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', index: true },
    orderIdCode: { type: String, index: true, default: 'SYSTEM' },
    executionId: { type: String, index: true },
    agentName: {
      type: String,
      enum: ['ORCHESTRATOR', 'INVENTORY', 'PROCUREMENT', 'TRANSPORT', 'FINANCE', 'OPERATIONS', 'APPROVAL', 'SYSTEM'],
      required: true,
      index: true,
    },
    action: { type: String, required: true },
    level: { type: String, enum: ['INFO', 'SUCCESS', 'WARN', 'ERROR'], default: 'INFO', index: true },
    detail: { type: String, required: true },
    durationMs: { type: Number, default: 0 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

export const AgentActivityLog = mongoose.model('AgentActivityLog', agentActivityLogSchema);
