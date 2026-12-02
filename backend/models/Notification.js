import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: { type: String, enum: ['INFO', 'ALERT', 'APPROVAL', 'ANOMALY', 'DELAY'], default: 'INFO' },
    targetRole: { type: String, enum: ['ALL', 'ADMIN', 'MANAGER', 'DIRECTOR', 'VIEWER'], default: 'ALL', index: true },
    orderIdCode: { type: String, default: '' },
    link: { type: String, default: '/' },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

export const Notification = mongoose.model('Notification', notificationSchema);
