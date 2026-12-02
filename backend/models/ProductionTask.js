import mongoose from 'mongoose';

const productionTaskSchema = new mongoose.Schema(
  {
    taskId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    stageName: { type: String, required: true },
    workCenter: { type: String, default: 'Assembly Line A' },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    durationDays: { type: Number, required: true, min: 1 },
    dependsOn: { type: String, default: null },
    progressPct: { type: Number, min: 0, max: 100, default: 0 },
    status: {
      type: String,
      enum: ['PENDING', 'BLOCKED', 'IN_PROGRESS', 'COMPLETED'],
      default: 'PENDING',
    },
    blockers: { type: [String], default: [] },
    isCriticalPath: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const ProductionTask = mongoose.model('ProductionTask', productionTaskSchema);
