import mongoose from 'mongoose';

const agentExecutionSchema = new mongoose.Schema(
  {
    executionId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', index: true },
    orderIdCode: { type: String, index: true },
    agentName: {
      type: String,
      enum: ['ORCHESTRATOR', 'INVENTORY', 'PROCUREMENT', 'TRANSPORT', 'FINANCE', 'OPERATIONS'],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['IDLE', 'RUNNING', 'COMPLETED', 'FAILED'],
      default: 'RUNNING',
      index: true,
    },
    currentActivity: { type: String, default: '' },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    durationMs: { type: Number, default: 0 },
    inputSummary: { type: mongoose.Schema.Types.Mixed, default: {} },
    outputSummary: { type: mongoose.Schema.Types.Mixed, default: {} },
    errorMessage: { type: String, default: '' },
  },
  { timestamps: true }
);

export const AgentExecution = mongoose.model('AgentExecution', agentExecutionSchema);
