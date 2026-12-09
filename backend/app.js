import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env, isOriginAllowed } from './config/env.js';
import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import procurementRoutes from './routes/procurementRoutes.js';
import transportRoutes from './routes/transportRoutes.js';
import financeRoutes from './routes/financeRoutes.js';
import operationsRoutes from './routes/operationsRoutes.js';
import approvalRoutes from './routes/approvalRoutes.js';
import agentRoutes from './routes/agentRoutes.js';
import { notFoundHandler, errorHandler } from './middleware/errorMiddleware.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => callback(null, isOriginAllowed(origin)),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  app.get('/', (req, res) => {
    res.json({
      status: 'OK',
      service: 'AgentOps Backend',
      health: '/api/health',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', service: 'AgentOps Backend', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/procurement', procurementRoutes);
  app.use('/api/transport', transportRoutes);
  app.use('/api/finance', financeRoutes);
  app.use('/api/operations', operationsRoutes);
  app.use('/api/approvals', approvalRoutes);
  app.use('/api/agents', agentRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
