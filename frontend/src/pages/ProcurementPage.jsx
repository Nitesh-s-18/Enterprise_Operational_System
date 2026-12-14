import { useEffect, useState } from 'react';
import { Sparkles, Scale, RefreshCw } from 'lucide-react';
import { api } from '../components/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSyncRefresh } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function ProcurementPage() {
  const { user } = useAuth();
  const canEdit = ['ADMIN', 'MANAGER'].includes(user?.role);

  const [data, setData] = useState({ purchaseOrders: [], suppliers: [], materials: [] });
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [simQty, setSimQty] = useState(150);
  const [simDueDays, setSimDueDays] = useState(8);
  const [comparison, setComparison] = useState(null);
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  const loadProcurement = async () => {
    try {
      const res = await api.get('/procurement');
      setData(res.data);
      if (res.data.materials?.length && !selectedMaterial) {
        setSelectedMaterial(res.data.materials[0]._id);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load procurement data');
    }
  };

  useEffect(() => {
    loadProcurement();
  }, []);

  useSyncRefresh(['procurement:updated', 'purchase:created', 'approval:approved', 'approval:rejected', 'shipment:updated'], loadProcurement);

  const switchToAlternativeVendor = async (poId) => {
    setError('');
    setBanner('');
    try {
      const res = await api.post(`/procurement/po/${poId}/reselect-vendor`);
      setBanner(`Switched to alternative PO ${res.data.newPo.poNumber} and updated Transport, Finance & Approval Centre.`);
      await loadProcurement();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to switch supplier');
    }
  };

  const runComparison = async () => {
    if (!selectedMaterial) return;
    try {
      const res = await api.get('/procurement/compare', {
        params: { materialId: selectedMaterial, quantity: simQty, dueDays: simDueDays },
      });
      setComparison(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Comparison failed');
    }
  };

  useEffect(() => {
    if (selectedMaterial) runComparison();
  }, [selectedMaterial]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Procurement & Supplier Intelligence</h1>
        <p className="text-sm text-slate-500">Weighted supplier scoring (40% Price · 35% Lead · 25% Rating), landed cost, delay risk & draft POs</p>
      </div>

      {error && <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-lg">{error}</div>}
      {banner && <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 rounded-lg">{banner}</div>}

      {/* Interactive Quote Comparison Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-end gap-3 justify-between">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">Live Supplier Scoring & Deadline Simulator</h2>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <select
              value={selectedMaterial}
              onChange={(e) => setSelectedMaterial(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {data.materials.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.materialId} — {m.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={simQty}
              onChange={(e) => setSimQty(e.target.value)}
              className="w-24 px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg"
              title="Quantity"
            />
            <input
              type="number"
              min={1}
              value={simDueDays}
              onChange={(e) => setSimDueDays(e.target.value)}
              className="w-24 px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg"
              title="Due Days"
            />
            <button onClick={runComparison} className="px-3.5 py-1.5 text-xs font-semibold bg-indigo-600 text-white rounded-lg">
              Rank Vendors
            </button>
          </div>
        </div>

        {comparison && (
          <>
            {comparison.explanation && (
              <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 flex items-start gap-2">
                <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-indigo-600" />
                <span>{comparison.explanation}</span>
              </div>
            )}
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Rank</th>
                    <th className="px-3 py-2.5">Vendor</th>
                    <th className="px-3 py-2.5 text-right">Unit Price</th>
                    <th className="px-3 py-2.5 text-right">Lead Days</th>
                    <th className="px-3 py-2.5 text-right">Rating</th>
                    <th className="px-3 py-2.5 text-right">On-Time</th>
                    <th className="px-3 py-2.5 text-right">Delay Risk</th>
                    <th className="px-3 py-2.5 text-right">Landed Cost</th>
                    <th className="px-3 py-2.5 text-right">Weighted Score</th>
                    <th className="px-3 py-2.5">Deadline</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {comparison.ranked.map((r, idx) => (
                    <tr key={r.quoteId} className={idx === 0 ? 'bg-emerald-50/40' : ''}>
                      <td className="px-3 py-2.5 font-bold">#{idx + 1}</td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">
                        {r.supplierName} <span className="text-slate-400">({r.city})</span>
                      </td>
                      <td className="px-3 py-2.5 text-right">₹{r.unitPrice}</td>
                      <td className="px-3 py-2.5 text-right">{r.leadDays}d</td>
                      <td className="px-3 py-2.5 text-right">{r.rating}/5</td>
                      <td className="px-3 py-2.5 text-right">{Math.round(r.onTimeRate * 100)}%</td>
                      <td className="px-3 py-2.5 text-right">
                        <StatusBadge value={r.delayRisk.delayRiskTier} /> ({r.delayRisk.delayRiskPct}%)
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium">₹{r.landedCost.toLocaleString('en-IN')}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-indigo-700">{r.weightedScore}</td>
                      <td className="px-3 py-2.5">
                        <StatusBadge value={r.meetsDeadline ? 'ON_TRACK' : 'DELAYED'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Purchase Orders Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Purchase Orders & Draft Recommendations</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">PO Number</th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Material</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3 text-right">Total (₹)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">AI Explanation</th>
                {canEdit && <th className="px-4 py-3 text-right">Vendor Switch</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.purchaseOrders.map((po) => (
                <tr key={po._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{po.poNumber}</td>
                  <td className="px-4 py-3 font-mono text-xs">{po.order?.orderId || '-'}</td>
                  <td className="px-4 py-3 text-xs">{po.material?.materialId}</td>
                  <td className="px-4 py-3 text-xs font-medium">{po.supplier?.name}</td>
                  <td className="px-4 py-3 text-right">{po.quantity}</td>
                  <td className="px-4 py-3 text-right font-semibold">₹{Number(po.totalAmount).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-3">
                    <StatusBadge value={po.status} />
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 max-w-xs">{po.llmExplanation || po.reason}</td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right">
                      {['REJECTED', 'PENDING_APPROVAL'].includes(po.status) && (
                        <button
                          onClick={() => switchToAlternativeVendor(po._id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-md whitespace-nowrap"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Next-Best Vendor
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
