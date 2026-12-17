import argon2 from 'argon2';
import {
  User,
  Department,
  Customer,
  Product,
  BillOfMaterials,
  Inventory,
  Order,
  Supplier,
  SupplierQuotation,
  PurchaseOrder,
  Vehicle,
  Shipment,
  FinancialTransaction,
  Payment,
  ProductionTask,
  Approval,
  AgentExecution,
  AgentActivityLog,
  Notification,
  Setting,
} from '../models/index.js';

function daysFromNow(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

export async function seedDatabase({ force = false } = {}) {
  if (!force) {
    const existingUsers = await User.estimatedDocumentCount();
    if (existingUsers > 0) {
      const demoEmails = ['admin@agentops.io', 'manager@agentops.io', 'director@agentops.io', 'viewer@agentops.io'];
      const legacyFilter = { email: { $in: demoEmails }, passwordHash: /^\$2[aby]\$/ };
      const legacyCount = await User.countDocuments(legacyFilter);
      if (legacyCount > 0) {
        const argonHash = await argon2.hash('Password123!', { type: argon2.argon2id });
        await User.updateMany(legacyFilter, { $set: { passwordHash: argonHash } });
      }
      return { seeded: false, message: 'Database already seeded' };
    }
  }

  // Clear all collections deterministically when force=true or empty DB
  await Promise.all([
    User.deleteMany({}),
    Department.deleteMany({}),
    Customer.deleteMany({}),
    Product.deleteMany({}),
    BillOfMaterials.deleteMany({}),
    Inventory.deleteMany({}),
    Order.deleteMany({}),
    Supplier.deleteMany({}),
    SupplierQuotation.deleteMany({}),
    PurchaseOrder.deleteMany({}),
    Vehicle.deleteMany({}),
    Shipment.deleteMany({}),
    FinancialTransaction.deleteMany({}),
    Payment.deleteMany({}),
    ProductionTask.deleteMany({}),
    Approval.deleteMany({}),
    AgentExecution.deleteMany({}),
    AgentActivityLog.deleteMany({}),
    Notification.deleteMany({}),
    Setting.deleteMany({}),
  ]);

  await Setting.create({
    key: 'GLOBAL',
    autoApproveThreshold: 20000,
    directorApproveThreshold: 60000,
    openExposureCap: 500000,
    priceAnomalyPctThreshold: 15,
    zScoreThreshold: 2.0,
    safetyStockZ: 1.65,
    geminiEnabled: true,
    companyName: 'AgentOps Enterprise Corp',
  });

  const departments = await Department.insertMany([
    { code: 'OPS', name: 'Operations & Manufacturing', annualBudget: 2500000, spentToDate: 820000, costCenter: 'CC-101' },
    { code: 'PROC', name: 'Strategic Procurement', annualBudget: 1800000, spentToDate: 640000, costCenter: 'CC-102' },
    { code: 'FIN', name: 'Enterprise Finance', annualBudget: 950000, spentToDate: 290000, costCenter: 'CC-103' },
    { code: 'LOG', name: 'Logistics & Fleet', annualBudget: 600000, spentToDate: 495000, costCenter: 'CC-104' }, // Near budget cap scenario
  ]);
  const deptMap = Object.fromEntries(departments.map((d) => [d.code, d]));

  const passwordHash = await argon2.hash('Password123!', { type: argon2.argon2id });
  const users = await User.insertMany([
    {
      name: 'Aarav Mehta',
      email: 'admin@agentops.io',
      passwordHash,
      role: 'ADMIN',
      department: deptMap.OPS._id,
      title: 'Chief Platform Administrator',
    },
    {
      name: 'Priya Sharma',
      email: 'manager@agentops.io',
      passwordHash,
      role: 'MANAGER',
      department: deptMap.PROC._id,
      title: 'Procurement & Order Manager',
    },
    {
      name: 'Vikram Rao',
      email: 'director@agentops.io',
      passwordHash,
      role: 'DIRECTOR',
      department: deptMap.FIN._id,
      title: 'VP of Finance & Operations',
    },
    {
      name: 'Sneha Nair',
      email: 'viewer@agentops.io',
      passwordHash,
      role: 'VIEWER',
      department: deptMap.LOG._id,
      title: 'Enterprise Operations Analyst',
    },
  ]);
  const userMap = Object.fromEntries(users.map((u) => [u.role, u]));

  const customers = await Customer.insertMany([
    { customerCode: 'CUST-001', name: 'ABC Technologies', industry: 'IT Services', contactEmail: 'procurement@abctech.in', city: 'Bengaluru', tier: 'PLATINUM' },
    { customerCode: 'CUST-002', name: 'Nexus Retail Ltd', industry: 'Retail Automation', contactEmail: 'supply@nexusretail.in', city: 'Mumbai', tier: 'GOLD' },
    { customerCode: 'CUST-003', name: 'Horizon Aero Systems', industry: 'Aerospace', contactEmail: 'ops@horizonaero.in', city: 'Hyderabad', tier: 'PLATINUM' },
    { customerCode: 'CUST-004', name: 'Quantum BioLabs', industry: 'Biotech', contactEmail: 'orders@quantumbio.in', city: 'Pune', tier: 'GOLD' },
    { customerCode: 'CUST-005', name: 'Apex Manufacturing', industry: 'Industrial', contactEmail: 'buying@apexmfg.in', city: 'Chennai', tier: 'STANDARD' },
  ]);
  const custMap = Object.fromEntries(customers.map((c) => [c.name, c]));

  const materials = await Inventory.insertMany([
    {
      materialId: 'MAT-CPU-I7',
      name: 'Intel Core Ultra Processor Module',
      category: 'Semiconductors',
      unit: 'pcs',
      onHandStock: 260,
      reservedStock: 120,
      reorderLevel: 180,
      unitCost: 420,
      weightKg: 0.25,
      storageLocation: 'WH-A1',
      leadTimeDays: 4,
      dailyUsageAvg: 35,
      demandVariability: 8,
      orderCost: 1800,
      holdingCost: 55,
      incomingPoQty: 100,
      monthlyConsumptionHistory: [880, 910, 950, 980, 1020, 1050],
      recentStockChanges: [-30, -35, -32, -38, -34, -36],
    },
    {
      materialId: 'MAT-DISP-15',
      name: '15.6" Anti-Glare IPS Display Panel',
      category: 'Displays',
      unit: 'pcs',
      onHandStock: 140,
      reservedStock: 60, // Available = 80 -> below reorderLevel 150 (low stock alert!)
      reorderLevel: 150,
      unitCost: 210,
      weightKg: 0.65,
      storageLocation: 'WH-B2',
      leadTimeDays: 5,
      dailyUsageAvg: 28,
      demandVariability: 7,
      orderCost: 1500,
      holdingCost: 30,
      incomingPoQty: 0,
      monthlyConsumptionHistory: [700, 740, 760, 810, 840, 890],
      recentStockChanges: [-25, -28, -29, -30, -27, -145], // Includes unusual stock drop
    },
    {
      materialId: 'MAT-CHASSIS-AL',
      name: 'Anodized Aluminum Laptop Chassis',
      category: 'Enclosures',
      unit: 'pcs',
      onHandStock: 620,
      reservedStock: 100,
      reorderLevel: 200,
      unitCost: 95,
      weightKg: 1.1,
      storageLocation: 'WH-C1',
      leadTimeDays: 3,
      dailyUsageAvg: 40,
      demandVariability: 6,
      orderCost: 900,
      holdingCost: 18,
      incomingPoQty: 0,
      monthlyConsumptionHistory: [1050, 1100, 1140, 1180, 1210, 1250],
      recentStockChanges: [-38, -42, -39, -41, -40, -43],
    },
    {
      materialId: 'MAT-BATT-65WH',
      name: '65Wh Li-Ion Smart Battery Pack',
      category: 'Power',
      unit: 'pcs',
      onHandStock: 180,
      reservedStock: 150, // Available = 30 -> imminent stockout!
      reorderLevel: 160,
      unitCost: 140,
      weightKg: 0.45,
      storageLocation: 'WH-HAZ1',
      expiryDate: daysFromNow(240),
      leadTimeDays: 6,
      dailyUsageAvg: 32,
      demandVariability: 9,
      orderCost: 1400,
      holdingCost: 28,
      incomingPoQty: 50,
      monthlyConsumptionHistory: [800, 830, 870, 910, 940, 990],
      recentStockChanges: [-30, -31, -33, -32, -34, -35],
    },
    {
      materialId: 'MAT-RAM-32GB',
      name: '32GB DDR5 ECC Memory Kit',
      category: 'Memory',
      unit: 'pcs',
      onHandStock: 450,
      reservedStock: 90,
      reorderLevel: 140,
      unitCost: 175,
      weightKg: 0.15,
      storageLocation: 'WH-A2',
      leadTimeDays: 3,
      dailyUsageAvg: 24,
      demandVariability: 5,
      orderCost: 1100,
      holdingCost: 22,
      incomingPoQty: 0,
      monthlyConsumptionHistory: [620, 650, 680, 700, 725, 750],
      recentStockChanges: [-22, -24, -25, -23, -24, -26],
    },
    {
      materialId: 'MAT-IOT-BOARD',
      name: 'Industrial ARM Telemetry PCB',
      category: 'Electronics',
      unit: 'pcs',
      onHandStock: 95,
      reservedStock: 20, // Available = 75 < reorderLevel 100
      reorderLevel: 100,
      unitCost: 260,
      weightKg: 0.35,
      storageLocation: 'WH-D1',
      leadTimeDays: 4,
      dailyUsageAvg: 18,
      demandVariability: 4,
      orderCost: 1250,
      holdingCost: 32,
      incomingPoQty: 40,
      monthlyConsumptionHistory: [420, 445, 470, 500, 520, 545],
      recentStockChanges: [-16, -18, -17, -19, -18, -20],
    },
  ]);
  const matMap = Object.fromEntries(materials.map((m) => [m.materialId, m]));

  const products = await Product.insertMany([
    {
      sku: 'PROD-LAPTOP-15',
      name: 'Enterprise Laptop Pro 15',
      aliases: ['laptop', 'laptops', 'enterprise laptop', 'laptop pro'],
      category: 'Computing Hardware',
      unitPrice: 1250,
      productionDays: 4,
      unitWeightKg: 2.45,
      description: '15.6-inch enterprise workstation laptop with Core Ultra CPU & 32GB DDR5.',
    },
    {
      sku: 'PROD-SERVER-EDGE',
      name: 'Edge AI Server Rack',
      aliases: ['server', 'servers', 'edge server', 'server rack'],
      category: 'Data Center',
      unitPrice: 4800,
      productionDays: 6,
      unitWeightKg: 14.5,
      description: 'High-density edge inference server chassis with redundant memory.',
    },
    {
      sku: 'PROD-IOT-GW',
      name: 'Industrial IoT Gateway',
      aliases: ['gateway', 'gateways', 'iot gateway', 'telemetry gateway'],
      category: 'Industrial IoT',
      unitPrice: 680,
      productionDays: 2,
      unitWeightKg: 1.6,
      description: 'Ruggedized factory floor telemetry gateway.',
    },
  ]);
  const prodMap = Object.fromEntries(products.map((p) => [p.sku, p]));

  await BillOfMaterials.insertMany([
    {
      product: prodMap['PROD-LAPTOP-15']._id,
      version: 'v2.1',
      items: [
        { material: matMap['MAT-CPU-I7']._id, materialCode: 'MAT-CPU-I7', quantityPerUnit: 1 },
        { material: matMap['MAT-DISP-15']._id, materialCode: 'MAT-DISP-15', quantityPerUnit: 1 },
        { material: matMap['MAT-CHASSIS-AL']._id, materialCode: 'MAT-CHASSIS-AL', quantityPerUnit: 1 },
        { material: matMap['MAT-BATT-65WH']._id, materialCode: 'MAT-BATT-65WH', quantityPerUnit: 1 },
        { material: matMap['MAT-RAM-32GB']._id, materialCode: 'MAT-RAM-32GB', quantityPerUnit: 1 },
      ],
    },
    {
      product: prodMap['PROD-SERVER-EDGE']._id,
      version: 'v1.4',
      items: [
        { material: matMap['MAT-CPU-I7']._id, materialCode: 'MAT-CPU-I7', quantityPerUnit: 2 },
        { material: matMap['MAT-RAM-32GB']._id, materialCode: 'MAT-RAM-32GB', quantityPerUnit: 4 },
        { material: matMap['MAT-CHASSIS-AL']._id, materialCode: 'MAT-CHASSIS-AL', quantityPerUnit: 2 },
      ],
    },
    {
      product: prodMap['PROD-IOT-GW']._id,
      version: 'v1.0',
      items: [
        { material: matMap['MAT-IOT-BOARD']._id, materialCode: 'MAT-IOT-BOARD', quantityPerUnit: 1 },
        { material: matMap['MAT-BATT-65WH']._id, materialCode: 'MAT-BATT-65WH', quantityPerUnit: 1 },
      ],
    },
  ]);

  const suppliers = await Supplier.insertMany([
    {
      supplierCode: 'SUP-SILICON',
      name: 'SiliconCore Distributors',
      city: 'Chennai',
      distanceKm: 350,
      rating: 4.8,
      pastOrdersTotal: 45,
      pastOrdersOnTime: 43,
      leadTimeHistoryDays: [3, 3, 4, 3, 3, 4, 3, 3],
      paymentTerms: 'Net 30',
      contactEmail: 'quotes@siliconcore.in',
    },
    {
      supplierCode: 'SUP-DECCAN',
      name: 'Deccan Precision Components',
      city: 'Hyderabad',
      distanceKm: 570,
      rating: 4.3,
      pastOrdersTotal: 38,
      pastOrdersOnTime: 31,
      leadTimeHistoryDays: [5, 6, 5, 7, 5, 6, 5, 6],
      paymentTerms: 'Net 45',
      contactEmail: 'sales@deccanprecision.in',
    },
    {
      supplierCode: 'SUP-SWIFT',
      name: 'SwiftTech Express Supply',
      city: 'Bengaluru',
      distanceKm: 45,
      rating: 4.9,
      pastOrdersTotal: 60,
      pastOrdersOnTime: 58,
      leadTimeHistoryDays: [2, 2, 2, 3, 2, 2, 2, 2],
      paymentTerms: 'Net 15',
      contactEmail: 'priority@swifttech.in',
    },
    {
      supplierCode: 'SUP-BUDGET',
      name: 'ValueParts Global',
      city: 'Pune',
      distanceKm: 840,
      rating: 3.4,
      pastOrdersTotal: 25,
      pastOrdersOnTime: 14,
      leadTimeHistoryDays: [8, 10, 12, 9, 11, 14, 10, 9],
      paymentTerms: 'Net 30',
      contactEmail: 'orders@valueparts.in',
    },
  ]);
  const supMap = Object.fromEntries(suppliers.map((s) => [s.supplierCode, s]));

  // Seed quotes for every material from multiple suppliers so weighted scoring & deadline checks work
  const quoteDefs = [];
  let qIdx = 1;
  const quoteMatrix = [
    ['MAT-CPU-I7', 'SUP-SILICON', 415, 3, 20],
    ['MAT-CPU-I7', 'SUP-DECCAN', 398, 5, 25],
    ['MAT-CPU-I7', 'SUP-SWIFT', 445, 2, 10],
    ['MAT-CPU-I7', 'SUP-BUDGET', 375, 11, 50],

    ['MAT-DISP-15', 'SUP-SILICON', 208, 4, 15],
    ['MAT-DISP-15', 'SUP-DECCAN', 195, 6, 20],
    ['MAT-DISP-15', 'SUP-SWIFT', 225, 2, 10],
    ['MAT-DISP-15', 'SUP-BUDGET', 180, 10, 30],

    ['MAT-CHASSIS-AL', 'SUP-SILICON', 94, 3, 20],
    ['MAT-CHASSIS-AL', 'SUP-DECCAN', 88, 5, 30],
    ['MAT-CHASSIS-AL', 'SUP-SWIFT', 105, 2, 10],

    ['MAT-BATT-65WH', 'SUP-SILICON', 138, 4, 20],
    ['MAT-BATT-65WH', 'SUP-DECCAN', 132, 6, 20],
    ['MAT-BATT-65WH', 'SUP-SWIFT', 152, 2, 10],
    ['MAT-BATT-65WH', 'SUP-BUDGET', 120, 12, 40],

    ['MAT-RAM-32GB', 'SUP-SILICON', 172, 3, 15],
    ['MAT-RAM-32GB', 'SUP-SWIFT', 188, 2, 10],
    ['MAT-RAM-32GB', 'SUP-DECCAN', 165, 5, 20],

    ['MAT-IOT-BOARD', 'SUP-SILICON', 255, 4, 10],
    ['MAT-IOT-BOARD', 'SUP-SWIFT', 278, 2, 10],
    ['MAT-IOT-BOARD', 'SUP-DECCAN', 242, 7, 15],
  ];
  for (const [mCode, sCode, unitPrice, leadDays, moq] of quoteMatrix) {
    quoteDefs.push({
      quoteId: `QT-${String(qIdx++).padStart(4, '0')}`,
      supplier: supMap[sCode]._id,
      material: matMap[mCode]._id,
      unitPrice,
      leadDays,
      moq,
      paymentTerms: supMap[sCode].paymentTerms,
      validUntil: daysFromNow(45),
      taxRatePct: 18,
    });
  }
  await SupplierQuotation.insertMany(quoteDefs);

  const vehicles = await Vehicle.insertMany([
    { vehicleId: 'VEH-VAN-01', name: 'Eicher Sprinter Van', type: 'VAN', capacityKg: 600, costPerKm: 18, availabilityStatus: 'AVAILABLE', driverName: 'Ramesh Kumar' },
    { vehicleId: 'VEH-LTR-02', name: 'Tata LPT 709 Light Truck', type: 'LIGHT_TRUCK', capacityKg: 2500, costPerKm: 32, availabilityStatus: 'AVAILABLE', driverName: 'Suresh Gowda' },
    { vehicleId: 'VEH-HTR-03', name: 'Ashok Leyland Heavy Hauler', type: 'HEAVY_TRUCK', capacityKg: 8000, costPerKm: 54, availabilityStatus: 'AVAILABLE', driverName: 'Manoj Patil' },
    { vehicleId: 'VEH-CNT-04', name: 'BharatBenz 20ft Container', type: 'CONTAINER', capacityKg: 15000, costPerKm: 78, availabilityStatus: 'IN_TRANSIT', driverName: 'Kiran Verma' },
  ]);

  // 6 months of historical completed orders for Demand Forecasting & MAPE + active scenario orders
  const historicalOrders = [];
  const custList = customers;
  const prodList = products;
  for (let monthOffset = 6; monthOffset >= 1; monthOffset--) {
    for (let j = 0; j < 2; j++) {
      const created = daysFromNow(-monthOffset * 30 + j * 10);
      const due = new Date(created.getTime() + 14 * 86400000);
      const prod = prodList[(monthOffset + j) % prodList.length];
      const cust = custList[(monthOffset + j) % custList.length];
      const qty = 60 + monthOffset * 15 + j * 25;
      historicalOrders.push({
        orderId: `ORD-HIST-${monthOffset}${j}`,
        customer: cust._id,
        customerName: cust.name,
        product: prod._id,
        productName: prod.name,
        quantity: qty,
        dueDate: due,
        promisedDeliveryDate: due,
        priority: 'MEDIUM',
        status: 'Completed',
        sourceType: 'SEED',
        totalOrderValue: qty * prod.unitPrice,
        orchestrationStatus: 'COMPLETED',
        lastOrchestratedAt: created,
        operationsStatus: 'ON_TRACK',
        slackDays: 3,
        estimatedCompletionDate: new Date(due.getTime() - 3 * 86400000),
        managementSummary: `Historical order fulfilled on schedule for ${cust.name}.`,
        createdBy: userMap.MANAGER._id,
        createdAt: created,
        updatedAt: due,
        timeline: [
          { status: 'Received', timestamp: created, note: 'Historical seeded order', actor: 'Seed' },
          { status: 'Completed', timestamp: due, note: 'Delivered in full', actor: 'Operations' },
        ],
      });
    }
  }
  await Order.insertMany(historicalOrders);

  // Active edge-case orders covering all scenarios from specification
  const activeOrders = await Order.insertMany([
    {
      orderId: 'ORD-2026-1001',
      customer: custMap['ABC Technologies']._id,
      customerName: 'ABC Technologies',
      product: prodMap['PROD-LAPTOP-15']._id,
      productName: 'Enterprise Laptop Pro 15',
      quantity: 220,
      dueDate: daysFromNow(10),
      promisedDeliveryDate: daysFromNow(10),
      priority: 'HIGH',
      status: 'Awaiting Approval',
      sourceType: 'SEED',
      totalOrderValue: 220 * 1250,
      orchestrationStatus: 'COMPLETED',
      lastOrchestratedAt: daysFromNow(-1),
      operationsStatus: 'AT_RISK',
      slackDays: 1,
      estimatedCompletionDate: daysFromNow(9),
      bomSnapshot: [
        { material: matMap['MAT-DISPLAY-15']?._id || matMap['MAT-DISP-15']._id, materialId: 'MAT-DISP-15', materialName: '15.6" Anti-Glare IPS Display Panel', requiredQty: 220, reservedQty: 80, shortageQty: 140 },
        { material: matMap['MAT-BATT-65WH']._id, materialId: 'MAT-BATT-65WH', materialName: '65Wh Li-Ion Smart Battery Pack', requiredQty: 220, reservedQty: 30, shortageQty: 190 },
      ],
      managementSummary: 'Shortage detected for Displays (140) and Batteries (190). Director approval required for ₹64,450 PO exposure.',
      createdBy: userMap.MANAGER._id,
      timeline: [
        { status: 'Received', timestamp: daysFromNow(-1), note: 'Order captured for ABC Technologies', actor: 'Priya Sharma' },
        { status: 'Awaiting Approval', timestamp: daysFromNow(-1), note: 'Orchestrator routed POs for Director & Manager approval', actor: 'Orchestrator' },
      ],
    },
    {
      orderId: 'ORD-2026-1002',
      customer: custMap['Horizon Aero Systems']._id,
      customerName: 'Horizon Aero Systems',
      product: prodMap['PROD-SERVER-EDGE']._id,
      productName: 'Edge AI Server Rack',
      quantity: 50,
      dueDate: daysFromNow(6), // Tight deadline -> DELAYED!
      promisedDeliveryDate: daysFromNow(6),
      priority: 'CRITICAL',
      status: 'Materials Ordered',
      sourceType: 'SEED',
      totalOrderValue: 50 * 4800,
      orchestrationStatus: 'COMPLETED',
      lastOrchestratedAt: daysFromNow(-2),
      operationsStatus: 'DELAYED',
      slackDays: -2,
      estimatedCompletionDate: daysFromNow(8),
      managementSummary: 'Critical deadline risk: vendor ETA + 6 production days leaves -2 days slack. Expedited SwiftTech route active.',
      createdBy: userMap.MANAGER._id,
      timeline: [
        { status: 'Received', timestamp: daysFromNow(-2), note: 'Expedite order received', actor: 'Priya Sharma' },
        { status: 'Materials Ordered', timestamp: daysFromNow(-1), note: 'POs dispatched after Director approval', actor: 'Vikram Rao' },
      ],
    },
    {
      orderId: 'ORD-2026-1003',
      customer: custMap['Nexus Retail Ltd']._id,
      customerName: 'Nexus Retail Ltd',
      product: prodMap['PROD-IOT-GW']._id,
      productName: 'Industrial IoT Gateway',
      quantity: 120,
      dueDate: daysFromNow(14),
      promisedDeliveryDate: daysFromNow(14),
      priority: 'MEDIUM',
      status: 'In Production',
      sourceType: 'SEED',
      totalOrderValue: 120 * 680,
      orchestrationStatus: 'COMPLETED',
      lastOrchestratedAt: daysFromNow(-3),
      operationsStatus: 'ON_TRACK',
      slackDays: 4,
      estimatedCompletionDate: daysFromNow(10),
      managementSummary: 'Materials received and production on track with +4 days slack.',
      createdBy: userMap.MANAGER._id,
      timeline: [
        { status: 'Received', timestamp: daysFromNow(-4), note: 'Standard retail rollout', actor: 'Priya Sharma' },
        { status: 'In Production', timestamp: daysFromNow(-1), note: 'Assembly line B active', actor: 'Operations' },
      ],
    },
  ]);
  const orderMap = Object.fromEntries(activeOrders.map((o) => [o.orderId, o]));

  // Purchase orders including: normal pending Manager approval, Director approval with Price Anomaly (>15%), and Duplicate PO scenario
  const pos = await PurchaseOrder.insertMany([
    {
      poNumber: 'PO-2026-5001',
      order: orderMap['ORD-2026-1001']._id,
      material: matMap['MAT-DISP-15']._id,
      supplier: supMap['SUP-SILICON']._id,
      department: deptMap.PROC._id,
      quantity: 140,
      unitPrice: 208,
      baselineUnitPrice: 210,
      totalAmount: 29120, // Between ₹20k and ₹60k -> MANAGER
      landedCost: 35480,
      leadDays: 4,
      expectedEta: daysFromNow(4),
      weightedScore: 0.86,
      meetsDeadline: true,
      status: 'PENDING_APPROVAL',
      reason: 'Best combined price-lead-rating score meeting production deadline.',
      llmExplanation: 'SiliconCore Distributors balances ₹208/unit pricing with a reliable 4-day lead time and 4.8 rating.',
    },
    {
      poNumber: 'PO-2026-5002',
      order: orderMap['ORD-2026-1001']._id,
      material: matMap['MAT-BATT-65WH']._id,
      supplier: supMap['SUP-SWIFT']._id,
      department: deptMap.PROC._id,
      quantity: 190,
      unitPrice: 340, // >15% above baseline 140 AND statistical z-score spike!
      baselineUnitPrice: 140,
      totalAmount: 64600, // >= ₹60,000 + Price Anomaly -> DIRECTOR
      landedCost: 77100,
      leadDays: 2,
      expectedEta: daysFromNow(2),
      weightedScore: 0.79,
      meetsDeadline: true,
      status: 'PENDING_APPROVAL',
      reason: 'Selected for 2-day emergency battery delivery; flagged for unit price spike.',
      llmExplanation: 'SwiftTech Express meets the urgent battery shortage deadline, though quoted ₹340/unit exceeds baseline ₹140 by 142.8%.',
    },
    {
      poNumber: 'PO-2026-5003',
      order: orderMap['ORD-2026-1002']._id,
      material: matMap['MAT-CPU-I7']._id,
      supplier: supMap['SUP-SILICON']._id,
      department: deptMap.OPS._id,
      quantity: 100,
      unitPrice: 415,
      baselineUnitPrice: 420,
      totalAmount: 41500,
      landedCost: 50100,
      leadDays: 3,
      expectedEta: daysFromNow(3),
      weightedScore: 0.91,
      meetsDeadline: false,
      status: 'IN_TRANSIT',
      reason: 'Approved expedited CPU procurement.',
      llmExplanation: 'SiliconCore offers optimal 3-day turnaround for Edge AI Server CPUs.',
    },
    {
      poNumber: 'PO-2026-5004',
      order: orderMap['ORD-2026-1002']._id,
      material: matMap['MAT-CPU-I7']._id,
      supplier: supMap['SUP-SILICON']._id,
      department: deptMap.OPS._id,
      quantity: 100,
      unitPrice: 415,
      baselineUnitPrice: 420,
      totalAmount: 41500, // Duplicate PO scenario!
      landedCost: 50100,
      leadDays: 3,
      expectedEta: daysFromNow(3),
      weightedScore: 0.91,
      meetsDeadline: false,
      status: 'PENDING_APPROVAL',
      reason: 'Duplicate CPU replenishment entry flagged by Finance Agent.',
      llmExplanation: 'Detected potential duplicate PO matching PO-2026-5003 for same vendor, material, and quantity.',
    },
  ]);
  const poMap = Object.fromEntries(pos.map((p) => [p.poNumber, p]));

  await Shipment.insertMany([
    {
      shipmentId: 'SHP-2026-3001',
      order: orderMap['ORD-2026-1001']._id,
      purchaseOrder: poMap['PO-2026-5001']._id,
      vehicle: vehicles[0]._id,
      originCity: 'Chennai',
      destinationCity: 'Bengaluru Plant',
      distanceKm: 350,
      totalWeightKg: 176.5,
      trips: 1,
      freightCost: 6300,
      capacityUtilisationPct: 29.4,
      scheduledPickupDate: daysFromNow(4),
      estimatedArrivalDate: daysFromNow(5),
      routeStops: ['Chennai Hub', 'Vellore', 'Bengaluru Plant'],
      status: 'PLANNED',
    },
    {
      shipmentId: 'SHP-2026-3002',
      order: orderMap['ORD-2026-1002']._id,
      purchaseOrder: poMap['PO-2026-5003']._id,
      vehicle: vehicles[1]._id,
      originCity: 'Chennai',
      destinationCity: 'Bengaluru Plant',
      distanceKm: 350,
      totalWeightKg: 725,
      trips: 1,
      freightCost: 11200,
      capacityUtilisationPct: 29.0,
      scheduledPickupDate: daysFromNow(1),
      estimatedArrivalDate: daysFromNow(3),
      routeStops: ['Chennai Hub', 'Hosur', 'Bengaluru Plant'],
      status: 'IN_TRANSIT',
    },
  ]);

  // Seed historical + anomaly financial transactions (with groundTruthAnomaly for Precision/Recall evaluation!)
  await FinancialTransaction.insertMany([
    { txId: 'TX-2026-01', order: orderMap['ORD-2026-1003']._id, department: deptMap.OPS._id, type: 'PO_COMMITMENT', amount: 18500, baselineAmount: 18200, invoiceNumber: 'INV-9001', zScore: 0.15, isFlagged: false, groundTruthAnomaly: false, threeWayMatchStatus: 'MATCHED', status: 'SETTLED' },
    { txId: 'TX-2026-02', order: orderMap['ORD-2026-1003']._id, department: deptMap.PROC._id, type: 'PO_COMMITMENT', amount: 19200, baselineAmount: 19000, invoiceNumber: 'INV-9002', zScore: 0.21, isFlagged: false, groundTruthAnomaly: false, threeWayMatchStatus: 'MATCHED', status: 'SETTLED' },
    { txId: 'TX-2026-03', order: orderMap['ORD-2026-1001']._id, purchaseOrder: poMap['PO-2026-5001']._id, department: deptMap.PROC._id, type: 'PO_COMMITMENT', amount: 29120, baselineAmount: 29400, invoiceNumber: 'INV-9003', zScore: -0.1, isFlagged: false, groundTruthAnomaly: false, threeWayMatchStatus: 'PENDING', status: 'VALIDATED' },
    { txId: 'TX-2026-04', order: orderMap['ORD-2026-1001']._id, purchaseOrder: poMap['PO-2026-5002']._id, department: deptMap.PROC._id, type: 'PO_COMMITMENT', amount: 64600, baselineAmount: 26600, invoiceNumber: 'INV-9004', zScore: 3.12, isFlagged: true, flagReasons: ['Unit price 142.9% above baseline (>15%)', 'Statistical price Z-score 3.12 exceeds 2.0'], groundTruthAnomaly: true, threeWayMatchStatus: 'MISMATCH', status: 'FLAGGED' },
    { txId: 'TX-2026-05', order: orderMap['ORD-2026-1002']._id, purchaseOrder: poMap['PO-2026-5004']._id, department: deptMap.OPS._id, type: 'PO_COMMITMENT', amount: 41500, baselineAmount: 42000, invoiceNumber: 'INV-9005', zScore: 0.05, isFlagged: true, flagReasons: ['Duplicate PO detected matching PO-2026-5003'], groundTruthAnomaly: true, threeWayMatchStatus: 'PENDING', status: 'FLAGGED' },
  ]);

  await Payment.insertMany([
    { paymentId: 'PAY-2026-01', purchaseOrder: poMap['PO-2026-5001']._id, order: orderMap['ORD-2026-1001']._id, supplier: supMap['SUP-SILICON']._id, amount: 29120, dueDate: daysFromNow(34), earlyDiscountDeadline: daysFromNow(10), status: 'ON_HOLD', flags: [] },
    { paymentId: 'PAY-2026-02', purchaseOrder: poMap['PO-2026-5002']._id, order: orderMap['ORD-2026-1001']._id, supplier: supMap['SUP-SWIFT']._id, amount: 64600, dueDate: daysFromNow(32), earlyDiscountDeadline: daysFromNow(8), status: 'ON_HOLD', flags: ['Price spike > 15%'] },
    { paymentId: 'PAY-2026-03', purchaseOrder: poMap['PO-2026-5003']._id, order: orderMap['ORD-2026-1002']._id, supplier: supMap['SUP-SILICON']._id, amount: 41500, dueDate: daysFromNow(-5), status: 'OVERDUE', flags: [] },
    { paymentId: 'PAY-2026-04', purchaseOrder: poMap['PO-2026-5004']._id, order: orderMap['ORD-2026-1002']._id, supplier: supMap['SUP-SILICON']._id, amount: 41500, dueDate: daysFromNow(45), status: 'UNPAID', flags: ['Duplicate PO'] },
  ]);

  await ProductionTask.insertMany([
    { taskId: 'TASK-1001-A', order: orderMap['ORD-2026-1001']._id, stageName: 'Material Receiving & QC', workCenter: 'Dock 2', startDate: daysFromNow(4), endDate: daysFromNow(5), durationDays: 1, progressPct: 0, status: 'BLOCKED', blockers: ['PO-2026-5001 awaiting Manager approval', 'PO-2026-5002 flagged & awaiting Director approval'] },
    { taskId: 'TASK-1001-B', order: orderMap['ORD-2026-1001']._id, stageName: 'Laptop Assembly & Burn-In', workCenter: 'Assembly Line A', startDate: daysFromNow(5), endDate: daysFromNow(9), durationDays: 4, dependsOn: 'TASK-1001-A', progressPct: 0, status: 'PENDING', blockers: [] },
    { taskId: 'TASK-1002-A', order: orderMap['ORD-2026-1002']._id, stageName: 'Server Rack Integration', workCenter: 'DataCenter Bay 1', startDate: daysFromNow(2), endDate: daysFromNow(8), durationDays: 6, progressPct: 25, status: 'BLOCKED', blockers: ['Inbound CPU shipment in transit (ETA +3d)', 'Duplicate PO-2026-5004 held by Finance'] },
    { taskId: 'TASK-1003-A', order: orderMap['ORD-2026-1003']._id, stageName: 'IoT PCB Soldering & Enclosure', workCenter: 'Assembly Line B', startDate: daysFromNow(-1), endDate: daysFromNow(1), durationDays: 2, progressPct: 70, status: 'IN_PROGRESS', blockers: [] },
  ]);

  await Approval.insertMany([
    {
      approvalId: 'APR-2026-001',
      order: orderMap['ORD-2026-1001']._id,
      purchaseOrder: poMap['PO-2026-5001']._id,
      type: 'PURCHASE_ORDER',
      amount: 29120,
      riskLevel: 'MEDIUM',
      requiredRole: 'MANAGER',
      status: 'PENDING',
      financeFlagged: false,
      requestedByName: 'Orchestrator Agent',
      deadline: daysFromNow(2),
      history: [{ action: 'REQUESTED', actorName: 'Orchestrator Agent', actorRole: 'SYSTEM', note: 'Amount ₹29,120 falls in Manager threshold (₹20k–₹60k).' }],
    },
    {
      approvalId: 'APR-2026-002',
      order: orderMap['ORD-2026-1001']._id,
      purchaseOrder: poMap['PO-2026-5002']._id,
      type: 'HIGH_RISK_FINANCE',
      amount: 64600,
      riskLevel: 'CRITICAL',
      requiredRole: 'DIRECTOR',
      status: 'PENDING',
      financeFlagged: true,
      flagSummary: ['Unit price 142.9% above baseline', 'Z-score 3.12 outlier'],
      requestedByName: 'Orchestrator Agent',
      deadline: daysFromNow(1),
      history: [{ action: 'REQUESTED', actorName: 'Orchestrator Agent', actorRole: 'SYSTEM', note: 'Amount ≥ ₹60,000 and Finance Anomaly Flag raised risk tier to CRITICAL.' }],
    },
    {
      approvalId: 'APR-2026-003',
      order: orderMap['ORD-2026-1002']._id,
      purchaseOrder: poMap['PO-2026-5004']._id,
      type: 'HIGH_RISK_FINANCE',
      amount: 41500,
      riskLevel: 'HIGH',
      requiredRole: 'DIRECTOR',
      status: 'PENDING',
      financeFlagged: true,
      flagSummary: ['Duplicate PO detected matching PO-2026-5003'],
      requestedByName: 'Orchestrator Agent',
      deadline: daysFromNow(1),
      history: [{ action: 'REQUESTED', actorName: 'Orchestrator Agent', actorRole: 'SYSTEM', note: 'Finance duplicate-PO flag escalated Manager tier to Director.' }],
    },
  ]);

  const baseTime = Date.now() - 15 * 60000;
  const agentNames = ['ORCHESTRATOR', 'INVENTORY', 'PROCUREMENT', 'TRANSPORT', 'FINANCE', 'OPERATIONS'];
  await AgentExecution.insertMany(
    agentNames.map((agentName, i) => ({
      executionId: `EXEC-SEED-${i + 1}`,
      order: orderMap['ORD-2026-1001']._id,
      orderIdCode: 'ORD-2026-1001',
      agentName,
      status: 'COMPLETED',
      currentActivity: `Completed ${agentName.toLowerCase()} evaluation for ORD-2026-1001`,
      startedAt: new Date(baseTime + i * 60000),
      completedAt: new Date(baseTime + i * 60000 + 840),
      durationMs: 420 + i * 110,
      outputSummary: { status: 'OK', seeded: true },
    }))
  );

  await AgentActivityLog.insertMany([
    { timestamp: new Date(baseTime + 0 * 60000), order: orderMap['ORD-2026-1001']._id, orderIdCode: 'ORD-2026-1001', agentName: 'ORCHESTRATOR', action: 'ORDER_RECEIVED', level: 'INFO', detail: 'New order ORD-2026-1001 (220x Enterprise Laptop Pro 15) received for orchestration.', durationMs: 120 },
    { timestamp: new Date(baseTime + 1 * 60000), order: orderMap['ORD-2026-1001']._id, orderIdCode: 'ORD-2026-1001', agentName: 'INVENTORY', action: 'STOCK_ANALYSIS', level: 'WARN', detail: 'BOM explosion identified shortages: 140 Displays (MAT-DISP-15) and 190 Batteries (MAT-BATT-65WH).', durationMs: 310 },
    { timestamp: new Date(baseTime + 2 * 60000), order: orderMap['ORD-2026-1001']._id, orderIdCode: 'ORD-2026-1001', agentName: 'PROCUREMENT', action: 'SUPPLIER_COMPARISON', level: 'SUCCESS', detail: 'Ranked 4 suppliers; recommended SiliconCore (score 0.86) and SwiftTech (score 0.79).', durationMs: 490 },
    { timestamp: new Date(baseTime + 3 * 60000), order: orderMap['ORD-2026-1001']._id, orderIdCode: 'ORD-2026-1001', agentName: 'TRANSPORT', action: 'SHIPMENT_PLANNED', level: 'INFO', detail: 'Allocated Eicher Sprinter Van (1 trip, 350 km, ₹6,300 freight).', durationMs: 260 },
    { timestamp: new Date(baseTime + 4 * 60000), order: orderMap['ORD-2026-1001']._id, orderIdCode: 'ORD-2026-1001', agentName: 'FINANCE', action: 'ANOMALY_DETECTED', level: 'WARN', detail: 'Flagged PO-2026-5002: unit price ₹340 is 142.9% above baseline ₹140 (z-score 3.12).', durationMs: 380 },
    { timestamp: new Date(baseTime + 5 * 60000), order: orderMap['ORD-2026-1001']._id, orderIdCode: 'ORD-2026-1001', agentName: 'OPERATIONS', action: 'SLACK_CALCULATED', level: 'WARN', detail: 'Order ORD-2026-1001 marked AT_RISK (1 day slack) due to pending approvals.', durationMs: 240 },
    { timestamp: new Date(baseTime + 6 * 60000), order: orderMap['ORD-2026-1001']._id, orderIdCode: 'ORD-2026-1001', agentName: 'ORCHESTRATOR', action: 'APPROVAL_REQUESTED', level: 'INFO', detail: 'Created APR-2026-001 (Manager) and APR-2026-002 (Director) pending human authorization.', durationMs: 180 },
  ]);

  await Notification.insertMany([
    { title: 'Director Approval Required: Price Spike', message: 'PO-2026-5002 (₹64,600) flagged with +142.9% unit price anomaly.', type: 'ANOMALY', targetRole: 'DIRECTOR', orderIdCode: 'ORD-2026-1001', link: '/approvals' },
    { title: 'Manager Approval Required', message: 'PO-2026-5001 (₹29,120) for SiliconCore Distributors awaits review.', type: 'APPROVAL', targetRole: 'MANAGER', orderIdCode: 'ORD-2026-1001', link: '/approvals' },
    { title: 'Critical Order Delay Alert', message: 'ORD-2026-1002 for Horizon Aero Systems has -2 days slack.', type: 'DELAY', targetRole: 'ALL', orderIdCode: 'ORD-2026-1002', link: '/operations' },
    { title: 'Low Stock Alert: Batteries', message: 'MAT-BATT-65WH available stock (30) is critically below reorder level (160).', type: 'ALERT', targetRole: 'ALL', link: '/inventory' },
  ]);

  return { seeded: true, message: 'Enterprise synthetic dataset seeded successfully' };
}
