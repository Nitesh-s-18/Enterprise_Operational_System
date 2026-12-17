import mongoose from 'mongoose';
import argon2 from 'argon2';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['ADMIN', 'MANAGER', 'DIRECTOR', 'VIEWER'],
      default: 'VIEWER',
      index: true,
    },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
    title: { type: String, default: 'Enterprise User' },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

userSchema.methods.comparePassword = async function (candidatePassword) {
  try {
    return await argon2.verify(this.passwordHash, candidatePassword);
  } catch {
    return false;
  }
};

export const User = mongoose.model('User', userSchema);
