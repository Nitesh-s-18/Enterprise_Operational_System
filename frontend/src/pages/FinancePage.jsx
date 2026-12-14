import { useEffect, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { Landmark, Flag, CheckCircle, Plus } from 'lucide-react';
import { api } from '../components/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSyncRefresh } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { Modal } from '../components/Modal.jsx';

export function FinancePage() {
  const { user } = useAuth();
  const canSettle = ['ADMIN', 'DIRECTOR', 'MANAGER'].includes(user?.role);

  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txForm, setTxForm] = useState({ type: 'INVOICE', amount: 45000, baselineAmount: 25000, departmentCode: 'PROC', invoiceNumber: '' });

  const loadFinance = async () => {
    try {
      const res = await api.get('/finance');
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load finance data');
    }
  };

  useEffect(() => {
    loadFinance();
  }, []);

  useSyncRefresh(['finance:updated', 'finance:anomaly', 'approval:approved', 'approval:rejected', 'purchase:created', 'shipment:updated'], loadFinance);

  const createTx = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/finance/transactions', {
        ...txForm,
        amount: Number(txForm.amount),
        baselineAmount: Number(txForm.baselineAmount),
      });
      setTxModalOpen(false);
      await loadFinance();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to record transaction');
    }
  };

  const settlePayment = async (id) => {
    setError('');
    try {
      await api.post(`/finance/payments/${id}/settle`);
      await loadFinance();
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to settle payment');
    }
  };

  if (!data) return <div className="p-6 text-sm text-slate-500">Loading financial controls...</div>;

  const { payments, transactions, summary } = data;
  const exposurePct = Math.min(100, Math.round((summary.openExposure / summary.exposureCap) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Finance & Anomaly Detection</h1>
          <p className="text-sm text-slate-500">Open payables exposure, ageing buckets, &gt;15% price spikes, duplicate PO checks &amp; Z-score outliers</p>
        </div>
        {canSettle && (
          <button
            onClick={() => setTxModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Record Transaction
          </button>
        )}
      </div>

      {error && <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-lg">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 flex justify-between">
            <span>Open Payables Exposure</span>
            <Landmark className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            ₹{Number(summary.openExposure).toLocaleString('en-IN')}
          </div>
          <div className="mt-2 w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full ${exposurePct > 90 ? 'bg-rose-600' : 'bg-indigo-600'}`}
              style={{ width: `${exposurePct}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Cap: ₹{summary.exposureCap.toLocaleString('en-IN')} ({exposurePct}%)</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 flex justify-between">
            <span>Flagged Transactions</span>
            <Flag className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-rose-600 mt-1">{summary.flaggedCount}</div>
          <div className="text-xs text-slate-500 mt-1">Requires Finance / Director review</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Anomaly Precision / Recall</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            {Math.round(summary.anomalyMetrics.precision * 100)}% / {Math.round(summary.anomalyMetrics.recall * 100)}%
          </div>
          <div className="text-xs text-slate-500 mt-1">F1 Score: {summary.anomalyMetrics.f1}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Payables Ageing</div>
          <div className="h-20 mt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.ageing}>
                <XAxis dataKey="bucket" tick={{ fontSize: 9 }} />
                <Tooltip />
                <Bar dataKey="amount" fill="#4f46e5" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Flagged & All Transactions */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Financial Transactions & Anomaly Audit</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">TX ID</th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Amount (₹)</th>
                <th className="px-4 py-3 text-right">Baseline (₹)</th>
                <th className="px-4 py-3 text-right">Z-Score</th>
                <th className="px-4 py-3">3-Way Match</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Anomaly Reasons</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((tx) => (
                <tr key={tx._id} className={tx.isFlagged ? 'bg-rose-50/40' : 'hover:bg-slate-50'}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{tx.txId}</td>
                  <td className="px-4 py-3 font-mono text-xs">{tx.order?.orderId || '-'}</td>
                  <td className="px-4 py-3 text-xs">{tx.type}</td>
                  <td className="px-4 py-3 text-right font-semibold">₹{tx.amount.toLocaleString('en-IN')}</td>
                  <td className="px-4 py-3 text-right text-xs text-slate-500">₹{tx.baselineAmount.toLocaleString('en-IN')}</td>
                  <td className={`px-4 py-3 text-right font-mono text-xs ${Math.abs(tx.zScore) > 2 ? 'text-rose-600 font-bold' : 'text-slate-600'}`}>
                    {tx.zScore}
                  </td>
                  <td className="px-4 py-3"><StatusBadge value={tx.threeWayMatchStatus} /></td>
                  <td className="px-4 py-3"><StatusBadge value={tx.status} /></td>
                  <td className="px-4 py-3 text-xs text-rose-700">{tx.flagReasons?.join('; ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment Schedule */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Supplier Payment Schedule (Net 30)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Payment ID</th>
                <th className="px-4 py-3">PO</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3">Status</th>
                {canSettle && <th className="px-4 py-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => (
                <tr key={p._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{p.paymentId}</td>
                  <td className="px-4 py-3 font-mono text-xs">{p.purchaseOrder?.poNumber || '-'}</td>
                  <td className="px-4 py-3 text-xs">{p.supplier?.name || '-'}</td>
                  <td className="px-4 py-3 text-right font-semibold">₹{p.amount.toLocaleString('en-IN')}</td>
                  <td className="px-4 py-3 text-xs">{new Date(p.dueDate).toLocaleDateString()}</td>
                  <td className="px-4 py-3"><StatusBadge value={p.status} /></td>
                  {canSettle && (
                    <td className="px-4 py-3 text-right">
                      {p.status !== 'PAID' && (
                        <button
                          onClick={() => settlePayment(p._id)}
                          disabled={p.status === 'ON_HOLD'}
                          title={p.status === 'ON_HOLD' ? 'Approval required before payment settlement' : 'Mark Paid'}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-md disabled:opacity-40"
                        >
                          <CheckCircle className="w-3 h-3" />
                          Settle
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

      <Modal open={txModalOpen} onClose={() => setTxModalOpen(false)} title="Record Financial Transaction (Live Anomaly Check)">
        <form onSubmit={createTx} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Type</label>
              <select value={txForm.type} onChange={(e) => setTxForm({ ...txForm, type: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="INVOICE">INVOICE</option>
                <option value="PO_COMMITMENT">PO_COMMITMENT</option>
                <option value="FREIGHT">FREIGHT</option>
                <option value="ADJUSTMENT">ADJUSTMENT</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Department</label>
              <select value={txForm.departmentCode} onChange={(e) => setTxForm({ ...txForm, departmentCode: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="PROC">PROC</option>
                <option value="OPS">OPS</option>
                <option value="FIN">FIN</option>
                <option value="LOG">LOG</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Amount (₹)</label>
              <input type="number" min={1} required value={txForm.amount} onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Baseline (₹)</label>
              <input type="number" min={0} required value={txForm.baselineAmount} onChange={(e) => setTxForm({ ...txForm, baselineAmount: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Invoice Number (optional duplicate check)</label>
            <input placeholder="e.g. INV-9001" value={txForm.invoiceNumber} onChange={(e) => setTxForm({ ...txForm, invoiceNumber: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTxModalOpen(false)} className="px-4 py-2 text-sm rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-lg">Validate &amp; Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
