import { PurchaseOrder, Supplier, SupplierQuotation, Inventory } from '../models/index.js';
import { rankSupplierQuotes, proposeNextBestVendorForPO } from '../agents/procurementAgent.js';
import { explainVendorSelection } from '../services/llmService.js';
import { reselectAlternativeVendor } from '../services/syncService.js';

export async function listProcurementData(req, res, next) {
  try {
    const [purchaseOrders, suppliers, quotations, materials] = await Promise.all([
      PurchaseOrder.find({}).populate('order supplier material department').sort({ createdAt: -1 }).lean(),
      Supplier.find({}).sort({ rating: -1 }).lean(),
      SupplierQuotation.find({}).populate('supplier material').lean(),
      Inventory.find({}).sort({ materialId: 1 }).lean(),
    ]);

    res.json({ purchaseOrders, suppliers, quotations, materials });
  } catch (err) {
    next(err);
  }
}

export async function compareSuppliersForMaterial(req, res, next) {
  try {
    const { materialId, quantity = 100, dueDays = 10, productionDays = 3 } = req.query;
    const material = await Inventory.findById(materialId);
    if (!material) return res.status(404).json({ error: 'Material not found' });

    const quotes = await SupplierQuotation.find({ material: materialId }).populate('supplier');
    const dueDate = new Date(Date.now() + Number(dueDays) * 86400000);
    const ranked = rankSupplierQuotes({
      quotes,
      shortageQty: Number(quantity),
      dueDate,
      productionDays: Number(productionDays),
    });

    let explanation = '';
    if (ranked.length) {
      const exp = await explainVendorSelection({
        materialName: material.name,
        shortageQty: Number(quantity),
        selectedVendor: ranked[0],
        alternatives: ranked.slice(1),
      });
      explanation = exp.explanation;
    }

    res.json({ material, ranked, explanation });
  } catch (err) {
    next(err);
  }
}

export async function getNextBestVendor(req, res, next) {
  try {
    const result = await proposeNextBestVendorForPO(req.params.poId);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function switchPOToNextBestVendor(req, res, next) {
  try {
    const result = await reselectAlternativeVendor(req.params.poId, req.user);
    res.json(result);
  } catch (err) {
    if (/No alternative suppliers/i.test(err.message)) {
      return res.status(400).json({ error: err.message });
    }
    next(err);
  }
}
