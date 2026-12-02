import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema(
  {
    customerCode: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true, index: true },
    industry: { type: String, default: 'Enterprise Technology' },
    contactEmail: { type: String, required: true, lowercase: true, trim: true },
    contactPhone: { type: String, default: '+91-9800000000' },
    city: { type: String, default: 'Bengaluru' },
    tier: { type: String, enum: ['PLATINUM', 'GOLD', 'STANDARD'], default: 'GOLD' },
    creditLimit: { type: Number, default: 5000000, min: 0 },
  },
  { timestamps: true }
);

export const Customer = mongoose.model('Customer', customerSchema);
