import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../app.js';
import { seedDatabase } from '../seed/seedData.js';
import { connectDB } from '../config/db.js';
import { Customer, Product, Approval, AgentActivityLog } from '../models/index.js';

let mongod;
let app;
let managerToken;
let directorToken;
let viewerToken;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await connectDB(mongod.getUri());
  await seedDatabase({ force: true });
  app = createApp();

  const [mgrLogin, dirLogin, viewLogin] = await Promise.all([
    request(app).post('/api/auth/login').send({ email: 'manager@agentops.io', password: 'Password123!' }),
    request(app).post('/api/auth/login').send({ email: 'director@agentops.io', password: 'Password123!' }),
    request(app).post('/api/auth/login').send({ email: 'viewer@agentops.io', password: 'Password123!' }),
  ]);

  managerToken = mgrLogin.body.token;
  directorToken = dirLogin.body.token;
  viewerToken = viewLogin.body.token;
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('AgentOps End-to-End API & Multi-Agent Workflow', () => {
  test('Health check and seeded dashboard KPIs return live MongoDB data', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('OK');

    const dash = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.kpis.totalOrders).toBeGreaterThanOrEqual(15);
    expect(dash.body.kpis.activeAiAgents).toBe(6);
    expect(dash.body.kpis.pendingApprovals).toBeGreaterThanOrEqual(3);
  });

  test('RBAC prevents VIEWER from creating orders or approving requests', async () => {
    const customer = await Customer.findOne({});
    const product = await Product.findOne({});

    const createRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        customerId: String(customer._id),
        productId: String(product._id),
        quantity: 25,
        dueDate: new Date(Date.now() + 12 * 86400000).toISOString(),
      });
    expect(createRes.status).toBe(403);

    const pendingApr = await Approval.findOne({ status: 'PENDING' });
    const aprRes = await request(app)
      .post(`/api/approvals/${pendingApr._id}/decide`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ action: 'APPROVE' });
    expect(aprRes.status).toBe(403);
  });

  test('RBAC prevents MANAGER from approving DIRECTOR-tier approval', async () => {
    const dirApr = await Approval.findOne({ requiredRole: 'DIRECTOR', status: 'PENDING' });
    expect(dirApr).toBeTruthy();

    const res = await request(app)
      .post(`/api/approvals/${dirApr._id}/decide`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ action: 'APPROVE' });
    expect(res.status).toBe(403);
  });

  test('NL parsing + Full Multi-Agent Order Orchestration + Duplicate prevention + Approval flow', async () => {
    // 1. Parse natural-language order
    const parseRes = await request(app)
      .post('/api/orders/parse-nl')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        prompt: 'ABC Technologies requires 300 laptops within 12 days.',
        autoOrchestrate: false,
      });
    expect(parseRes.status).toBe(200);
    expect(parseRes.body.parsed.quantity).toBe(300);

    // 2. Create and auto-orchestrate order through all 6 agents via LangGraph
    const createRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        customerId: parseRes.body.parsed.customerId,
        productId: parseRes.body.parsed.productId,
        quantity: 300,
        dueDate: new Date(Date.now() + 12 * 86400000).toISOString(),
        priority: 'HIGH',
        autoOrchestrate: true,
      });

    expect(createRes.status).toBe(201);
    const createdOrder = createRes.body.order;
    expect(createdOrder.orchestrationStatus).toBe('COMPLETED');
    expect(createdOrder.bomSnapshot.length).toBeGreaterThan(0);
    expect(['Awaiting Approval', 'Materials Ordered', 'Ready for Production']).toContain(createdOrder.status);

    // 3. Verify duplicate orchestration is blocked
    const dupOrch = await request(app)
      .post(`/api/orders/${createdOrder._id}/orchestrate`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(dupOrch.status).toBe(409);

    // 4. Verify actual AgentActivityLog entries were written for this order
    const logs = await AgentActivityLog.find({ orderIdCode: createdOrder.orderId });
    expect(logs.length).toBeGreaterThanOrEqual(5);

    // 5. Verify Director can approve Director-tier approval created for this or seeded order
    const dirApproval = await Approval.findOne({ requiredRole: 'DIRECTOR', status: 'PENDING' });
    const dirApproveRes = await request(app)
      .post(`/api/approvals/${dirApproval._id}/decide`)
      .set('Authorization', `Bearer ${directorToken}`)
      .send({ action: 'APPROVE', reason: 'Verified for production continuity' });
    expect(dirApproveRes.status).toBe(200);
    expect(dirApproveRes.body.approval.status).toBe('APPROVED');
  });
});
