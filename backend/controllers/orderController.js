import {
  Order,
  Customer,
  Product,
  BillOfMaterials,
  PurchaseOrder,
  Shipment,
  Approval,
  ProductionTask,
} from '../models/index.js';
import { parseNaturalLanguageOrder } from '../services/llmService.js';
import { orchestrateOrder } from '../orchestrator/agentOrchestrator.js';
import { emitSyncEvent } from '../services/socketService.js';

const ALLOWED_TRANSITIONS = {
  Received: ['Awaiting Approval', 'Ready for Production', 'Cancelled'],
  'Awaiting Approval': ['Materials Ordered', 'Ready for Production', 'Cancelled'],
  'Materials Ordered': ['Ready for Production', 'In Production', 'Cancelled'],
  'Ready for Production': ['In Production', 'Completed', 'Cancelled'],
  'In Production': ['Completed', 'Cancelled'],
  Completed: [],
  Error: ['Received', 'Cancelled'],
  Cancelled: [],
};

export async function listOrders(req, res, next) {
  try {
    const { status, priority, search } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (search) {
      filter.$or = [
        { orderId: new RegExp(search, 'i') },
        { customerName: new RegExp(search, 'i') },
        { productName: new RegExp(search, 'i') },
      ];
    }

    const orders = await Order.find(filter)
      .populate('customer product')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ orders });
  } catch (err) {
    next(err);
  }
}

export async function getOrderDetail(req, res, next) {
  try {
    const order = await Order.findById(req.params.id).populate('customer product');
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const [purchaseOrders, shipments, approvals, tasks] = await Promise.all([
      PurchaseOrder.find({ order: order._id }).populate('supplier material'),
      Shipment.find({ order: order._id }).populate('vehicle'),
      Approval.find({ order: order._id }).populate('purchaseOrder'),
      ProductionTask.find({ order: order._id }).sort({ startDate: 1 }),
    ]);

    res.json({ order, purchaseOrders, shipments, approvals, tasks });
  } catch (err) {
    next(err);
  }
}

export async function getOrderMetadata(req, res, next) {
  try {
    const [customers, products, boms] = await Promise.all([
      Customer.find({}).sort({ name: 1 }).lean(),
      Product.find({}).sort({ name: 1 }).lean(),
      BillOfMaterials.find({}).populate('items.material').lean(),
    ]);
    res.json({ customers, products, boms });
  } catch (err) {
    next(err);
  }
}

export async function createOrder(req, res, next) {
  try {
    const { customerId, productId, quantity, dueDate, priority, autoOrchestrate } = req.validatedBody;
    const parsedDue = new Date(dueDate);
    if (parsedDue.getTime() < Date.now() - 86400000) {
      return res.status(400).json({ error: 'Due date cannot be in the past' });
    }

    const [customer, product, bom] = await Promise.all([
      Customer.findById(customerId),
      Product.findById(productId),
      BillOfMaterials.findOne({ product: productId }).populate('items.material'),
    ]);

    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    if (!product) return res.status(404).json({ error: 'Product not found' });

    // Prevent duplicate order submission within 2 minutes with identical signature
    const dedupeKey = `${customer._id}-${product._id}-${quantity}-${parsedDue.toISOString().slice(0, 10)}`;
    const recentDup = await Order.findOne({
      dedupeKey,
      createdAt: { $gte: new Date(Date.now() - 2 * 60000) },
      status: { $ne: 'Cancelled' },
    });
    if (recentDup) {
      return res.status(409).json({
        error: `Duplicate order blocked: ${recentDup.orderId} already exists with identical parameters.`,
      });
    }

    const orderId = `ORD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const bomPreview = (bom?.items || []).map((b) => ({
      material: b.material._id,
      materialId: b.material.materialId,
      materialName: b.material.name,
      requiredQty: Math.ceil(b.quantityPerUnit * quantity),
      reservedQty: 0,
      shortageQty: 0,
    }));

    const order = await Order.create({
      orderId,
      customer: customer._id,
      customerName: customer.name,
      product: product._id,
      productName: product.name,
      quantity,
      dueDate: parsedDue,
      promisedDeliveryDate: parsedDue,
      priority,
      status: 'Received',
      dedupeKey,
      sourceType: 'MANUAL',
      totalOrderValue: Number((quantity * product.unitPrice).toFixed(2)),
      bomSnapshot: bomPreview,
      createdBy: req.user._id,
      timeline: [
        {
          status: 'Received',
          timestamp: new Date(),
          note: `Order created by ${req.user.name} (${req.user.role})`,
          actor: req.user.name,
        },
      ],
    });

    let orchestration = null;
    if (autoOrchestrate) {
      orchestration = await orchestrateOrder(order._id, {
        actorName: req.user.name,
        actorId: req.user._id,
      });
    }

    const refreshed = await Order.findById(order._id).populate('customer product');
    emitSyncEvent('order:created', { order: refreshed });
    emitSyncEvent('dashboard:updated', { source: 'order_created', orderId: refreshed.orderId });
    res.status(201).json({ order: refreshed, orchestrated: Boolean(orchestration) });
  } catch (err) {
    next(err);
  }
}

export async function parseNaturalLanguage(req, res, next) {
  try {
    const { prompt, autoOrchestrate } = req.validatedBody;
    const [customers, products] = await Promise.all([Customer.find({}), Product.find({})]);
    const parsed = await parseNaturalLanguageOrder(prompt, customers, products);

    const customer =
      customers.find((c) => String(c._id) === String(parsed.matchedCustomerId)) ||
      customers.find((c) => c.name.toLowerCase() === parsed.customerName.toLowerCase()) ||
      customers[0];

    const product =
      products.find((p) => String(p._id) === String(parsed.matchedProductId)) ||
      products[0];

    const dueDate = new Date(Date.now() + parsed.daysUntilDue * 86400000);

    if (!autoOrchestrate) {
      return res.json({
        parsed: {
          ...parsed,
          customerId: customer?._id,
          customerName: customer?.name || parsed.customerName,
          productId: product?._id,
          productName: product?.name || parsed.productQuery,
          dueDate: dueDate.toISOString().slice(0, 10),
        },
      });
    }

    const orderId = `ORD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const order = await Order.create({
      orderId,
      customer: customer._id,
      customerName: customer.name,
      product: product._id,
      productName: product.name,
      quantity: parsed.quantity,
      dueDate,
      promisedDeliveryDate: dueDate,
      priority: parsed.priority || 'MEDIUM',
      status: 'Received',
      sourceType: parsed.sourceType,
      rawPrompt: prompt,
      totalOrderValue: Number((parsed.quantity * product.unitPrice).toFixed(2)),
      createdBy: req.user._id,
      timeline: [
        {
          status: 'Received',
          timestamp: new Date(),
          note: `Parsed from NL prompt (${parsed.sourceType}): "${prompt}"`,
          actor: req.user.name,
        },
      ],
    });

    await orchestrateOrder(order._id, { actorName: req.user.name, actorId: req.user._id });
    const refreshed = await Order.findById(order._id).populate('customer product');
    emitSyncEvent('order:created', { order: refreshed });
    emitSyncEvent('dashboard:updated', { source: 'order_nl_created', orderId: refreshed.orderId });
    res.status(201).json({ parsed, order: refreshed });
  } catch (err) {
    next(err);
  }
}

export async function triggerOrchestration(req, res, next) {
  try {
    const result = await orchestrateOrder(req.params.id, {
      actorName: req.user.name,
      actorId: req.user._id,
    });
    const order = await Order.findById(req.params.id).populate('customer product');
    res.json({ order, orchestration: result });
  } catch (err) {
    if (/Duplicate orchestration blocked/i.test(err.message)) {
      return res.status(409).json({ error: err.message });
    }
    next(err);
  }
}

export async function updateOrderStatus(req, res, next) {
  try {
    const { status, note } = req.validatedBody;
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const allowed = ALLOWED_TRANSITIONS[order.status] || [];
    if (!allowed.includes(status)) {
      return res.status(400).json({
        error: `Invalid status transition from "${order.status}" to "${status}". Allowed: ${allowed.join(', ') || 'None'}`,
      });
    }

    // Enforce human approval gate before moving to Materials Ordered / Ready for Production / In Production
    if (['Materials Ordered', 'Ready for Production', 'In Production'].includes(status)) {
      const pendingApprovals = await Approval.countDocuments({ order: order._id, status: 'PENDING' });
      if (pendingApprovals > 0) {
        return res.status(409).json({
          error: `Cannot advance order to "${status}" while ${pendingApprovals} approval(s) remain PENDING.`,
        });
      }
    }

    order.status = status;
    order.timeline.push({
      status,
      timestamp: new Date(),
      note: note || `Status updated to ${status}`,
      actor: req.user.name,
    });
    await order.save();

    emitSyncEvent('order:updated', { order });
    emitSyncEvent('dashboard:updated', { source: 'order_status', orderId: order.orderId });
    res.json({ order });
  } catch (err) {
    next(err);
  }
}
