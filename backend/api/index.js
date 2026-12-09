import { connectDB } from '../config/db.js';
import { createApp } from '../app.js';
import { seedDatabase } from '../seed/seedData.js';

let initializedPromise;

async function getApp() {
  if (!initializedPromise) {
    initializedPromise = (async () => {
      await connectDB();
      await seedDatabase({ force: false });
      return createApp();
    })();
  }
  return initializedPromise;
}

export default async function handler(req, res) {
  const app = await getApp();
  return app(req, res);
}
