import { useEffect, useState } from 'react';
import { Package, AlertTriangle, TrendingUp, Edit3 } from 'lucide-react';
import { api } from '../components/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSyncRefresh } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { Modal } from '../components/Modal.jsx';

export function InventoryPage() {
  const { user } = useAuth();
  const canEdit = ['ADMIN', 'MANAGER'].includes(user?.role);

  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({});
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [onHandInput, setOnHandInput] = useState(0);
  const [reorderInput, setReorderInput] = useState(0);
  const [error, setError] = useState('');

  const loadInventory = async () => {
    try {
      const { data } = await api.get('/inventory');
      setItems(data.items || []);
      setSummary(data.summary || {});
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load inventory');
    }
  };

  useEffect(() => {
    loadInventory();
  }, []);

  useSyncRefresh(['inventory:updated', 'inventory:shortage', 'order:created', 'shipment:updated', 'operations:updated'], loadInventory);

  const saveEdit = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/inventory/${editing._id}`, {
        onHandStock: Number(onHandInput),
        reorderLevel: Number(reorderInput),
      });
      setEditing(null);
      await loadInventory();
    } catch (err) {
      setError(err.response?.data?.error || 'Update failed');
    }
  };

  const filtered = items.filter(
    (i) =>
      i.materialId.toLowerCase().includes(search.toLowerCase()) ||
      i.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Storage & Inventory Intelligence</h1>
        <p className="text-sm text-slate-500">Free-stock availability, safety stock, EOQ, ABC classification, and demand forecasting</p>
      </div>

      {error && <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-lg">{error}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 flex items-center justify-between">
            <span>Total SKUs</span>
            <Package className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{summary.totalItems || 0}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Stock Value</div>
          <div className="text-2xl font-bold text-indigo-700 mt-1">
            ₹{Number(summary.totalStockValue || 0).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 flex items-center justify-between">
            <span>Low-Stock Alerts</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-rose-600 mt-1">{summary.lowStockCount || 0}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 flex items-center justify-between">
            <span>Unusual Stock Drops</span>
            <TrendingUp className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{summary.unusualChangeCount || 0}</div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by Material ID or name..."
          className="w-full sm:w-80 px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Material</th>
                <th className="px-4 py-3">ABC</th>
                <th className="px-4 py-3 text-right">On-Hand</th>
                <th className="px-4 py-3 text-right">Reserved</th>
                <th className="px-4 py-3 text-right">Available</th>
                <th className="px-4 py-3 text-right">Reorder Pt</th>
                <th className="px-4 py-3 text-right">Cover (d)</th>
                <th className="px-4 py-3 text-right">EOQ</th>
                <th className="px-4 py-3 text-right">Next Mo Forecast (MAPE)</th>
                <th className="px-4 py-3">Alert</th>
                {canEdit && <th className="px-4 py-3 text-right">Adjust</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => (
                <tr key={item._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs font-semibold text-slate-900">{item.materialId}</div>
                    <div className="text-xs text-slate-500">{item.name} · {item.storageLocation}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-xs font-bold text-slate-700">
                      {item.metrics.abcClass}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">{item.onHandStock}</td>
                  <td className="px-4 py-3 text-right text-slate-500">{item.reservedStock}</td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900">{item.metrics.available}</td>
                  <td className="px-4 py-3 text-right text-xs text-slate-600">
                    {item.metrics.reorderPoint} <span className="text-slate-400">(SS {item.metrics.safetyStock})</span>
                  </td>
                  <td className="px-4 py-3 text-right">{item.metrics.daysOfCover}d</td>
                  <td className="px-4 py-3 text-right">{item.metrics.eoq}</td>
                  <td className="px-4 py-3 text-right text-xs">
                    <span className="font-semibold text-indigo-700">{item.metrics.forecast.recommendedForecast}</span>{' '}
                    <span className="text-slate-400">({item.metrics.forecast.bestMape}%)</span>
                  </td>
                  <td className="px-4 py-3 space-y-1">
                    {item.metrics.belowReorderLevel ? (
                      <StatusBadge value="FLAGGED" className="text-[11px]" />
                    ) : (
                      <StatusBadge value="ON_TRACK" className="text-[11px]" />
                    )}
                    {item.metrics.unusualStockChange && (
                      <div className="text-[10px] text-amber-700 font-medium">Z-Drop: {item.metrics.stockChangeZ}</div>
                    )}
                  </td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          setEditing(item);
                          setOnHandInput(item.onHandStock);
                          setReorderInput(item.reorderLevel);
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={`Adjust Stock: ${editing?.materialId || ''}`}>
        <form onSubmit={saveEdit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">On-Hand Stock</label>
            <input type="number" min={0} value={onHandInput} onChange={(e) => setOnHandInput(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reorder Level</label>
            <input type="number" min={0} value={reorderInput} onChange={(e) => setReorderInput(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-sm text-slate-600 rounded-lg hover:bg-slate-100">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-lg">
              Save Changes
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
