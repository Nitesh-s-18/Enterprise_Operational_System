import { Inventory, Setting } from '../models/index.js';
import { assignAbcClassifications } from '../agents/inventoryAgent.js';
import { syncAfterInventoryChange } from '../services/syncService.js';

export async function listInventory(req, res, next) {
  try {
    const [settings, items] = await Promise.all([
      Setting.findOne({ key: 'GLOBAL' }).lean(),
      Inventory.find({}).sort({ materialId: 1 }).lean(),
    ]);
    const safetyStockZ = settings?.safetyStockZ ?? 1.65;
    const enriched = assignAbcClassifications(items, safetyStockZ);

    const summary = {
      totalItems: enriched.length,
      totalStockValue: Number(enriched.reduce((acc, i) => acc + i.metrics.stockValue, 0).toFixed(2)),
      lowStockCount: enriched.filter((i) => i.metrics.belowReorderLevel).length,
      unusualChangeCount: enriched.filter((i) => i.metrics.unusualStockChange).length,
    };

    res.json({ items: enriched, summary });
  } catch (err) {
    next(err);
  }
}

export async function updateInventoryItem(req, res, next) {
  try {
    const item = await Inventory.findById(req.params.id);
    if (!item) return res.status(404).json({ error: 'Inventory material not found' });

    const { onHandStock, reservedStock, reorderLevel, unitCost, storageLocation } = req.validatedBody;
    if (typeof onHandStock === 'number') {
      const delta = onHandStock - item.onHandStock;
      item.recentStockChanges = [...(item.recentStockChanges || []).slice(-9), delta];
      item.onHandStock = onHandStock;
    }
    if (typeof reservedStock === 'number') {
      item.reservedStock = Math.min(reservedStock, item.onHandStock);
    }
    if (typeof reorderLevel === 'number') item.reorderLevel = reorderLevel;
    if (typeof unitCost === 'number') item.unitCost = unitCost;
    if (storageLocation) item.storageLocation = storageLocation;

    await item.save();

    // Trigger cross-module inventory sync (re-evaluates active orders, shortages, POs, notifications & Socket.IO)
    const syncResult = await syncAfterInventoryChange(item._id, req.user?.name || 'Manager');
    res.json({ item: syncResult.material, sync: syncResult });
  } catch (err) {
    next(err);
  }
}
