import mongoose from 'mongoose';

const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'GLOBAL' },
    autoApproveThreshold: { type: Number, default: 20000 },
    directorApproveThreshold: { type: Number, default: 60000 },
    openExposureCap: { type: Number, default: 500000 },
    priceAnomalyPctThreshold: { type: Number, default: 15 },
    zScoreThreshold: { type: Number, default: 2.0 },
    safetyStockZ: { type: Number, default: 1.65 },
    geminiEnabled: { type: Boolean, default: true },
    companyName: { type: String, default: 'AgentOps Enterprise Corp' },
  },
  { timestamps: true }
);

export const Setting = mongoose.model('Setting', settingSchema);
