import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Plus, Sparkles, Play, Search, Eye } from 'lucide-react';
import { api } from '../components/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSyncRefresh } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { Modal } from '../components/Modal.jsx';

export function OrdersPage() {
  const { user } = useAuth();
  const canEdit = ['ADMIN', 'MANAGER'].includes(user?.role);

  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState({ customers: [], products: [], boms: [] });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [detailOrder, setDetailOrder] = useState(null);
  const [nlPrompt, setNlPrompt] = useState('ABC Technologies requires 250 laptops within 12 days.');
  const [parsing, setParsing] = useState(false);
  const [orchestratingId, setOrchestratingId] = useState(null);

  const { register, handleSubmit, setValue, watch, reset } = useForm({
    defaultValues: {
      customerId: '',
      customCustomerName: '',
      productId: '',
      customProductName: '',
      quantity: 100,
      dueDate: new Date(Date.now() + 12 * 86400000).toISOString().slice(0, 10),
      priority: 'MEDIUM',
      autoOrchestrate: true,
    },
  });

  const selectedCustomerId = watch('customerId');
  const selectedProductId = watch('productId');
  const customProductName = watch('customProductName');
  const selectedQty = Number(watch('quantity') || 0);

  const loadData = async () => {
    setLoading(true);
    try {
      const [ordRes, metaRes] = await Promise.all([
        api.get('/orders', { params: { search: search || undefined, status: statusFilter || undefined } }),
        api.get('/orders/metadata'),
      ]);
      setOrders(ordRes.data.orders || []);
      setMeta(metaRes.data);
      if (metaRes.data.customers.length && !watch('customerId')) {
        setValue('customerId', metaRes.data.customers[0]._id);
      }
      if (metaRes.data.products.length && !watch('productId')) {
        setValue('productId', metaRes.data.products[0]._id);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  useSyncRefresh(
    ['order:created', 'order:updated', 'approval:approved', 'approval:rejected', 'shipment:updated', 'operations:updated'],
    () => {
      loadData();
      if (detailOrder?.order?._id) openDetail(detailOrder.order._id);
    }
  );

  const handleNlParse = async () => {
    setParsing(true);
    setError('');
    try {
      const { data } = await api.post('/orders/parse-nl', { prompt: nlPrompt, autoOrchestrate: false });
      const p = data.parsed;
      if (p.isCustomCustomer && p.customerName) {
        setValue('customerId', '__custom__');
        setValue('customCustomerName', p.customerName);
      } else if (p.customerId) {
        setValue('customerId', p.customerId);
        setValue('customCustomerName', '');
      }
      if (p.productId) setValue('productId', p.productId);
      setValue('customProductName', p.isCustomProduct && p.productName ? p.productName : '');
      setValue('quantity', p.quantity);
      setValue('dueDate', p.dueDate);
      setValue('priority', p.priority || 'MEDIUM');
      setBanner(
        `AI parsed (${p.sourceType}): ${p.quantity}x ${p.productName} for ${p.customerName || 'Default Customer'}, due ${p.dueDate}`
      );
    } catch (err) {
      setError(err.response?.data?.error || 'NL parsing failed');
    } finally {
      setParsing(false);
    }
  };

  const onCreateOrder = async (values) => {
    setError('');
    setBanner('');
    try {
      const { data } = await api.post('/orders', values);
      setCreateOpen(false);
      reset();
      setBanner(`Order ${data.order.orderId} created${data.orchestrated ? ' & orchestrated across all 6 agents' : ''}.`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create order');
    }
  };

  const handleRunOrchestrator = async (orderId) => {
    setOrchestratingId(orderId);
    setError('');
    try {
      const { data } = await api.post(`/orders/${orderId}/orchestrate`);
      setBanner(`Orchestration completed for ${data.order.orderId}: status is now "${data.order.status}".`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Orchestration failed');
    } finally {
      setOrchestratingId(null);
    }
  };

  const openDetail = async (id) => {
    try {
      const { data } = await api.get(`/orders/${id}`);
      setDetailOrder(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to fetch order details');
    }
  };

  const advanceStatus = async (orderId, nextStatus) => {
    try {
      await api.patch(`/orders/${orderId}/status`, { status: nextStatus });
      setBanner(`Order status updated to ${nextStatus}`);
      await openDetail(orderId);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Status transition blocked');
    }
  };

  const selectedBom = meta.boms.find((b) => String(b.product) === String(selectedProductId));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Customer Order Management</h1>
          <p className="text-sm text-slate-500">BOM explosion, natural-language order intake, and multi-agent orchestration</p>
        </div>
        {canEdit && (
          <button
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg"
          >
            <Plus className="w-4 h-4" />
            New Order
          </button>
        )}
      </div>

      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>}
      {banner && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">{banner}</div>}

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadData()}
            placeholder="Search order ID, customer, or product..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Statuses</option>
          <option value="Received">Received</option>
          <option value="Awaiting Approval">Awaiting Approval</option>
          <option value="Materials Ordered">Materials Ordered</option>
          <option value="Ready for Production">Ready for Production</option>
          <option value="In Production">In Production</option>
          <option value="Completed">Completed</option>
        </select>
        <button onClick={loadData} className="px-3.5 py-2 text-sm font-medium bg-slate-100 hover:bg-slate-200 rounded-lg">
          Filter
        </button>
      </div>

      {/* Orders Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Order ID</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Ops Risk</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    Loading orders...
                  </td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr key={o._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">{o.orderId}</td>
                    <td className="px-4 py-3 text-slate-700">{o.customerName}</td>
                    <td className="px-4 py-3 text-slate-700">{o.productName}</td>
                    <td className="px-4 py-3 font-medium">{o.quantity}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{new Date(o.dueDate).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={o.priority} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={o.operationsStatus} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={o.status} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {canEdit && o.orchestrationStatus === 'PENDING' && (
                        <button
                          onClick={() => handleRunOrchestrator(o._id)}
                          disabled={orchestratingId === o._id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
                        >
                          <Play className="w-3 h-3" />
                          {orchestratingId === o._id ? 'Running...' : 'Orchestrate'}
                        </button>
                      )}
                      <button
                        onClick={() => openDetail(o._id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-100 text-slate-700 rounded-md hover:bg-slate-200"
                      >
                        <Eye className="w-3 h-3" />
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Order Modal with NL Parser & Live BOM */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create & Orchestrate Customer Order" maxWidth="max-w-2xl">
        <div className="space-y-5">
          <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-800">
              <Sparkles className="w-4 h-4" />
              <span>Natural-Language Order Intake (Groq + Fallback Validator)</span>
            </div>
            <div className="flex gap-2">
              <input
                value={nlPrompt}
                onChange={(e) => setNlPrompt(e.target.value)}
                className="flex-1 px-3 py-2 text-sm bg-white border border-indigo-200 rounded-lg"
                placeholder='e.g. "ABC Technologies requires 500 laptops within 12 days."'
              />
              <button
                type="button"
                onClick={handleNlParse}
                disabled={parsing}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
              >
                {parsing ? 'Parsing...' : 'AI Extract'}
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit(onCreateOrder)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Customer</label>
                <select {...register('customerId', { required: true })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  {meta.customers.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name} ({c.tier})
                    </option>
                  ))}
                  <option value="__custom__">+ Custom / New Customer</option>
                </select>
                {selectedCustomerId === '__custom__' && (
                  <input
                    {...register('customCustomerName', { required: selectedCustomerId === '__custom__' })}
                    placeholder="Enter custom customer name..."
                    className="mt-2 w-full px-3 py-2 text-sm border border-indigo-300 rounded-lg bg-indigo-50/40"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Product {customProductName ? '(BOM Template)' : ''}
                </label>
                <select {...register('productId', { required: true })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  {meta.products.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} (₹{p.unitPrice})
                    </option>
                  ))}
                </select>
                {customProductName && (
                  <input
                    {...register('customProductName')}
                    placeholder="Extracted custom product name..."
                    className="mt-2 w-full px-3 py-2 text-sm border border-indigo-300 rounded-lg bg-indigo-50/40"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Quantity</label>
                <input type="number" min={1} {...register('quantity', { required: true, min: 1 })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
                <input type="date" {...register('dueDate', { required: true })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                <select {...register('priority')} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input type="checkbox" {...register('autoOrchestrate')} className="rounded text-indigo-600" />
                  <span>Auto-run 6-Agent Orchestrator</span>
                </label>
              </div>
            </div>

            {selectedBom && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div className="text-xs font-semibold text-slate-700 mb-2">Bill of Materials (BOM Explosion Preview)</div>
                <div className="grid grid-cols-2 gap-1.5 text-xs text-slate-600">
                  {selectedBom.items.map((item) => (
                    <div key={item.materialCode} className="flex justify-between bg-white px-2.5 py-1.5 rounded border border-slate-200">
                      <span>{item.materialCode}</span>
                      <span className="font-semibold text-slate-900">{item.quantityPerUnit * selectedQty} pcs</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg">
                Submit Order
              </button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Order Detail Modal */}
      <Modal open={Boolean(detailOrder)} onClose={() => setDetailOrder(null)} title={`Order Detail: ${detailOrder?.order?.orderId || ''}`} maxWidth="max-w-3xl">
        {detailOrder && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div>
                <div className="text-xs text-slate-500">Customer</div>
                <div className="font-semibold">{detailOrder.order.customerName}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Product</div>
                <div className="font-semibold">{detailOrder.order.productName}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Status</div>
                <StatusBadge value={detailOrder.order.status} />
              </div>
              <div>
                <div className="text-xs text-slate-500">Slack / Ops</div>
                <div className="font-semibold">{detailOrder.order.slackDays ?? '-'}d ({detailOrder.order.operationsStatus})</div>
              </div>
            </div>

            {detailOrder.order.managementSummary && (
              <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-xs text-indigo-900">
                <span className="font-semibold">Orchestrator Summary: </span>
                {detailOrder.order.managementSummary}
              </div>
            )}

            {detailOrder.order.bomSnapshot?.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1.5">BOM & Shortage Breakdown</div>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3 py-2 text-left">Material</th>
                        <th className="px-3 py-2 text-right">Required</th>
                        <th className="px-3 py-2 text-right">Reserved</th>
                        <th className="px-3 py-2 text-right">Shortage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailOrder.order.bomSnapshot.map((b, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2">{b.materialId} — {b.materialName}</td>
                          <td className="px-3 py-2 text-right">{b.requiredQty}</td>
                          <td className="px-3 py-2 text-right">{b.reservedQty}</td>
                          <td className={`px-3 py-2 text-right font-semibold ${b.shortageQty > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {b.shortageQty}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {canEdit && detailOrder.order.status !== 'Completed' && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                {detailOrder.order.status === 'Materials Ordered' && (
                  <button
                    onClick={() => advanceStatus(detailOrder.order._id, 'Ready for Production')}
                    className="px-3 py-1.5 text-xs font-semibold bg-sky-600 text-white rounded-lg"
                  >
                    Mark Ready for Production
                  </button>
                )}
                {detailOrder.order.status === 'Ready for Production' && (
                  <button
                    onClick={() => advanceStatus(detailOrder.order._id, 'In Production')}
                    className="px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg"
                  >
                    Start Production
                  </button>
                )}
                {detailOrder.order.status === 'In Production' && (
                  <button
                    onClick={() => advanceStatus(detailOrder.order._id, 'Completed')}
                    className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg"
                  >
                    Complete Order
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
