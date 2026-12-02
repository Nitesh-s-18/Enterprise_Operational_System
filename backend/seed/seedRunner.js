import { connectDB } from '../config/db.js';
import { seedDatabase } from './seedData.js';
import mongoose from 'mongoose';

async function main() {
  try {
    await connectDB();
    const result = await seedDatabase({ force: true });
    console.log('[Seed]', result.message);
  } catch (err) {
    console.error('[Seed Error]', err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

main();
