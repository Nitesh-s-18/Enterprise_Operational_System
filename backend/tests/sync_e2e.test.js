import http from 'http';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { createApp } from '../app.js';
import { connectDB } from '../config/db.js';
import { seedDatabase } from '../seed/seedData.js';
import { initSocketIO } from '../services/socketService.js';
import {
  Customer,
  Product,
  Inventory,
  PurchaseOrder,
  Shipment,
  Approval,
  ProductionTask,
  Payment,
  Notification,
  Order,
  AgentActivityLog,
} from '../models/index.js';

let mongod;
let httpServer;
let baseUrl;
let app;
let managerToken;
let directorToken;
let adminToken;
let socketEvents = [];
let clientSocket;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await connectDB(mongod.getUri());
  await seedDatabase({ force: true });

  app = createApp();
  httpServer = http.createServer(app);
  initSocketIO(httpServer);

  await new Promise((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = httpServer.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;

  const [mgrLogin, dirLogin, admLogin] = await Promise.all([
    request(app).post('/api/auth/login').send({ email: 'manager@agentops.io', password: 'Password123!' }),
    request(app).post('/api/auth/login').send({ email: 'director@agentops.io', password: 'Password123!' }),
    request(app).post('/api/auth/login').send({ email: 'admin@agentops.io', password: 'Password123!' }),
  ]);

  managerToken = mgrLogin.body.token;
  directorToken = dirLogin.body.token;
  adminToken = admLogin.body.token;

  clientSocket = ioClient(baseUrl, {
    auth: { token: directorToken },
    transports: ['websocket'],
  });

  await new Promise((resolve, reject) => {
    clientSocket.on('connect', resolve);
    clientSocket.on('connect_error', reject);
  });

  const tracked = [
    'order:created',
    'order:updated',
    'inventory:updated',
    'inventory:shortage',
    'procurement:updated',
    'purchase:created',
    'approval:requested',
    'approval:approved',
    'approval:rejected',
    'shipment:updated',
    'finance:anomaly',
    'finance:updated',
    'operations:updated',
    'agent:completed',
    'agent:failed',
    'dashboard:updated',
  ];
  for (const ev of tracked) {
    clientSocket.on(ev, (payload) => {
      socketEvents.push({ event: ev, payload });
    });
  }
});

afterAll(async () => {
  if (clientSocket) clientSocket.disconnect();
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('Complete Cross-Module & Socket.IO Synchronization E2E', () => {
  test('Socket.IO rejects unauthenticated connections', async () => {
    const badSocket = ioClient(baseUrl, {
      auth: { token: 'invalid-token' },
      transports: ['websocket'],
    });
    const errMsg = await new Promise((resolve) => {
      badSocket.on('connect_error', (err) => resolve(err.message));
    });
    badSocket.disconnect();
    expect(errMsg).toMatch(/Authentication error/i);
  });

  test('Full 15-step 1,000-laptop scenario across all 6 agents, approvals, transport, inventory & operations', async () => {
    socketEvents = [];
    const customer = await Customer.findOne({ name: 'ABC Technologies' });
    const laptop = await Product.findOne({ sku: 'PROD-LAPTOP-15' });
    const dueDate = new Date(Date.now() + 12 * 86400000).toISOString();

    // 1. Manager creates an order for 1,000 laptops
    const createRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        customerId: String(customer._id),
        productId: String(laptop._id),
        quantity: 1000,
        dueDate,
        priority: 'HIGH',
        autoOrchestrate: true,
      });

    expect(createRes.status).toBe(201);
    const order = createRes.body.order;
    expect(order.quantity).toBe(1000);
    expect(order.orchestrationStatus).toBe('COMPLETED');
    expect(order.status).toBe('Awaiting Approval');

    // 2. Inventory Agent identified shortages
    expect(order.bomSnapshot.some((b) => b.shortageQty > 0)).toBe(true);

    // 3-6. Procurement POs, Finance validation, Transport plans, and Approvals created
    const pos = await PurchaseOrder.find({ order: order._id });
    const shipments = await Shipment.find({ order: order._id });
    const approvals = await Approval.find({ order: order._id, status: 'PENDING' });
    expect(pos.length).toBeGreaterThan(0);
    expect(shipments.length).toBe(pos.length);
    expect(approvals.length).toBeGreaterThan(0);

    // Guard check: Transport cannot dispatch unapproved shipment, Operations cannot start production
    const blockedDispatch = await request(app)
      .patch(`/api/transport/shipments/${shipments[0]._id}/status`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'DISPATCHED' });
    expect(blockedDispatch.status).toBe(409);

    const tasks = await ProductionTask.find({ order: order._id });
    const blockedProd = await request(app)
      .patch(`/api/operations/tasks/${tasks[0]._id}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'IN_PROGRESS', progressPct: 25 });
    expect(blockedProd.status).toBe(409);

    // 7-8. Approve all pending POs (Director can approve both Manager & Director tiers)
    for (const apr of approvals) {
      const decRes = await request(app)
        .post(`/api/approvals/${apr._id}/decide`)
        .set('Authorization', `Bearer ${directorToken}`)
        .send({ action: 'APPROVE', reason: 'Approved for 1,000 laptop run' });
      expect(decRes.status).toBe(200);
    }

    const updatedOrderAfterApproval = await Order.findById(order._id);
    expect(updatedOrderAfterApproval.status).toBe('Materials Ordered');

    const updatedPos = await PurchaseOrder.find({ order: order._id });
    expect(updatedPos.every((p) => p.status === 'ORDERED')).toBe(true);

    // 9-10. Shipment updates: DISPATCHED does NOT count stock yet; DELIVERED updates inventory & unlocks Ready for Production
    const firstPo = updatedPos[0];
    const matBefore = await Inventory.findById(firstPo.material);
    const onHandBefore = matBefore.onHandStock;

    const firstShipment = shipments.find((s) => String(s.purchaseOrder) === String(firstPo._id));
    const dispRes = await request(app)
      .patch(`/api/transport/shipments/${firstShipment._id}/status`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'DISPATCHED' });
    expect(dispRes.status).toBe(200);

    const matDuringTransit = await Inventory.findById(firstPo.material);
    expect(matDuringTransit.onHandStock).toBe(onHandBefore); // Must NOT increment before delivery!

    for (const shp of shipments) {
      const delivRes = await request(app)
        .patch(`/api/transport/shipments/${shp._id}/status`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ status: 'DELIVERED' });
      expect(delivRes.status).toBe(200);
    }

    // Duplicate delivery blocked (idempotency guard)
    const dupDeliv = await request(app)
      .patch(`/api/transport/shipments/${shipments[0]._id}/status`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'DELIVERED' });
    expect(dupDeliv.status).toBe(409);

    const matAfterDelivery = await Inventory.findById(firstPo.material);
    expect(matAfterDelivery.onHandStock).toBe(onHandBefore + firstPo.quantity);

    const orderReady = await Order.findById(order._id);
    expect(orderReady.status).toBe('Ready for Production');

    // 11. Operations starts production monitoring
    const startProd = await request(app)
      .patch(`/api/operations/tasks/${tasks[0]._id}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'IN_PROGRESS', progressPct: 40 });
    expect(startProd.status).toBe(200);
    expect(startProd.body.order.status).toBe('In Production');

    // 12-13. Operations simulates a production delay -> Orchestrator generates management alert
    const delayRes = await request(app)
      .patch(`/api/operations/tasks/${tasks[1]._id}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        status: 'BLOCKED',
        delayDays: 14,
        blockerReason: 'Simulated assembly line delay (+14d)',
      });
    expect(delayRes.status).toBe(200);
    expect(delayRes.body.order.operationsStatus).toBe('DELAYED');
    expect(delayRes.body.order.slackDays).toBeLessThan(0);
    expect(delayRes.body.delayAlert).toBeTruthy();

    // 14-15. Dashboard & Agent Monitoring reflect live updates + Socket.IO events received
    const [dashRes, monRes] = await Promise.all([
      request(app).get('/api/dashboard/summary').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/agents/monitoring').set('Authorization', `Bearer ${adminToken}`).query({ orderIdCode: order.orderId }),
    ]);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.kpis.delayedOrders).toBeGreaterThanOrEqual(1);
    expect(monRes.body.logs.length).toBeGreaterThanOrEqual(6);

    // Wait briefly for socket event delivery
    await new Promise((r) => setTimeout(r, 150));
    const receivedEventNames = new Set(socketEvents.map((e) => e.event));
    expect(receivedEventNames.has('order:created')).toBe(true);
    expect(receivedEventNames.has('inventory:shortage')).toBe(true);
    expect(receivedEventNames.has('purchase:created')).toBe(true);
    expect(receivedEventNames.has('approval:approved')).toBe(true);
    expect(receivedEventNames.has('shipment:updated')).toBe(true);
    expect(receivedEventNames.has('operations:updated')).toBe(true);
    expect(receivedEventNames.has('dashboard:updated')).toBe(true);
  });

  test('Rejection switches to alternative vendor, Inventory update recalculates shortages, Budget overrun escalates, Failed agent logs error, Duplicate order blocked', async () => {
    const customer = await Customer.findOne({});
    const gateway = await Product.findOne({ sku: 'PROD-IOT-GW' });
    const dueDate = new Date(Date.now() + 15 * 86400000).toISOString();

    // Create order without auto-orchestrate first, test duplicate order blocking
    const o1 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ customerId: String(customer._id), productId: String(gateway._id), quantity: 300, dueDate, autoOrchestrate: true });
    expect(o1.status).toBe(201);

    const dupOrder = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ customerId: String(customer._id), productId: String(gateway._id), quantity: 300, dueDate, autoOrchestrate: false });
    expect(dupOrder.status).toBe(409);

    // Rejection with alternative vendor switch
    const pendingApr = await Approval.findOne({ order: o1.body.order._id, status: 'PENDING' });
    if (pendingApr) {
      const rejRes = await request(app)
        .post(`/api/approvals/${pendingApr._id}/decide`)
        .set('Authorization', `Bearer ${directorToken}`)
        .send({ action: 'REJECT', reason: 'Vendor pricing rejected', switchToNextBestVendor: true });
      expect(rejRes.status).toBe(200);
      expect(rejRes.body.approval.status).toBe('REJECTED');
      if (rejRes.body.alternativeCreated) {
        expect(rejRes.body.alternativeCreated.newPo.poNumber).toContain('ALT');
      }
    }

    // Inventory update recalculates active order shortages
    const iotBoard = await Inventory.findOne({ materialId: 'MAT-IOT-BOARD' });
    const invUpd = await request(app)
      .patch(`/api/inventory/${iotBoard._id}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ onHandStock: iotBoard.onHandStock + 500 });
    expect(invUpd.status).toBe(200);
    expect(invUpd.body.sync.metrics.available).toBeGreaterThan(0);

    // Finance transaction exceeding budget triggers anomaly + Director escalation
    const finRes = await request(app)
      .post('/api/finance/transactions')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        orderId: String(o1.body.order._id),
        departmentCode: 'LOG', // LOG is near its annual budget cap
        type: 'INVOICE',
        amount: 250000,
        baselineAmount: 120000,
      });
    expect(finRes.status).toBe(201);
    expect(finRes.body.transaction.isFlagged).toBe(true);
    expect(finRes.body.escalatedApproval.requiredRole).toBe('DIRECTOR');

    // Failed agent execution: product without BOM causes clean error state & log
    const orphanProd = await Product.create({
      sku: 'PROD-NO-BOM',
      name: 'Unconfigured Prototype',
      category: 'R&D',
      unitPrice: 500,
      productionDays: 2,
    });
    const failOrderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        customerId: String(customer._id),
        productId: String(orphanProd._id),
        quantity: 5,
        dueDate: new Date(Date.now() + 20 * 86400000).toISOString(),
        autoOrchestrate: false,
      });
    expect(failOrderRes.status).toBe(201);

    const failOrch = await request(app)
      .post(`/api/orders/${failOrderRes.body.order._id}/orchestrate`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(failOrch.status).toBe(500);

    const failedOrder = await Order.findById(failOrderRes.body.order._id);
    expect(failedOrder.status).toBe('Error');
    expect(failedOrder.orchestrationStatus).toBe('FAILED');
    const errLogs = await AgentActivityLog.find({ orderIdCode: failedOrder.orderId, level: 'ERROR' });
    expect(errLogs.length).toBeGreaterThanOrEqual(1);

    // Double payment prevention
    const validPay = await Payment.findOne({ status: { $in: ['SCHEDULED', 'UNPAID', 'OVERDUE'] } });
    if (validPay) {
      const p1 = await request(app)
        .post(`/api/finance/payments/${validPay._id}/settle`)
        .set('Authorization', `Bearer ${directorToken}`);
      expect(p1.status).toBe(200);

      const p2 = await request(app)
        .post(`/api/finance/payments/${validPay._id}/settle`)
        .set('Authorization', `Bearer ${directorToken}`);
      expect(p2.status).toBe(409);
    }
  });
});
