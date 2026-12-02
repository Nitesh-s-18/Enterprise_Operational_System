import mongoose from 'mongoose';

const departmentSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    head: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    annualBudget: { type: Number, required: true, min: 0, default: 2500000 },
    spentToDate: { type: Number, required: true, min: 0, default: 0 },
    costCenter: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

export const Department = mongoose.model('Department', departmentSchema);
