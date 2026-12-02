import http from 'http';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { seedDatabase } from './seed/seedData.js';
import { initSocketIO } from './services/socketService.js';

async function bootstrap() {
  await connectDB();
  console.log('[DB] Connected to MongoDB');

  // Auto-seed on initial empty startup or when AUTO_SEED=true
  const seedRes = await seedDatabase({ force: false });
  if (seedRes.seeded) {
    console.log('[Seed]', seedRes.message);
  }

  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketIO(httpServer);

  httpServer.listen(env.port, () => {
    console.log(`[AgentOps] Backend + Socket.IO running on http://localhost:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Fatal]', err);
  process.exit(1);
});
