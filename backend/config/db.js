import dns from 'dns';
import mongoose from 'mongoose';
import { env } from './env.js';

let transactionSupported = null;

export async function connectDB(uri = env.mongodbUri) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  try {
    await mongoose.connect(uri);
  } catch (err) {
    if (uri.startsWith('mongodb+srv://') && /querySrv|ECONNREFUSED|ENOTFOUND/i.test(err?.message || '')) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      await mongoose.connect(uri);
    } else {
      throw err;
    }
  }
  await detectTransactionSupport();
  return mongoose.connection;
}

export async function detectTransactionSupport() {
  if (transactionSupported !== null) return transactionSupported;
  try {
    const admin = mongoose.connection.db.admin();
    const hello = await admin.command({ hello: 1 });
    transactionSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    transactionSupported = false;
  }
  return transactionSupported;
}

/**
 * Executes fn(session) inside a MongoDB transaction if supported by the topology,
 * otherwise runs fn(null) gracefully so standalone dev instances do not crash.
 */
export async function runWithTransaction(fn) {
  const supported = await detectTransactionSupport();
  if (!supported) {
    return fn(null);
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err) {
    // Fallback if topology rejects transactions dynamically (code 20: IllegalOperation)
    if (err?.code === 20 || /Transaction numbers are only allowed/i.test(err?.message || '')) {
      transactionSupported = false;
      return fn(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}
