import { useEffect, useState } from 'react';
import { Factory, AlertOctagon, Clock } from 'lucide-react';
import { api } from '../components/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSyncRefresh } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function OperationsPage() {
  const { user } = useAuth();
  const canEdit = ['ADMIN', 'MANAGER'].includes(user?.role);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const loadOps = async () => {
    try {
      const res = await api.get('/operations');
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load operations data');
    }
  };

  useEffect(() => {
    loadOps();
  }, []);

  useSyncRefresh(['operations:updated', 'shipment:updated', 'approval:approved', 'approval:rejected', 'order:created', 'order:updated'], loadOps);

  const updateTask = async (id, payload) => {
    setError('');
    try {
      await api.patch(`/operations/tasks/${id}`, payload);
      await loadOps();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update task');
    }
  };

  if (!data) return <div className="p-6 text-sm text-slate-500">Loading production schedules...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Operations & Production Monitoring</h1>
        <p className="text-sm text-slate-500">Schedule slack (ON_TRACK ≥ 2d · AT_RISK 0-1d · DELAYED &lt; 0d), critical path, and blockers</p>
      </div>

      {error && <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-lg">{error}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">OTIF Rate</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{data.summary.otifRatePct}%</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">On Track Orders</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{data.summary.onTrackCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">At-Risk Orders</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{data.summary.atRiskCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Delayed Orders</div>
          <div className="text-2xl font-bold text-rose-600 mt-1">{data.summary.delayedCount}</div>
        </div>
      </div>

      {/* Bottlenecks Panel */}
      {data.summary.bottlenecks.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 uppercase">
            <AlertOctagon className="w-4 h-4" />
            <span>Identified Production Bottlenecks & Blockers</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {data.summary.bottlenecks.map((b) => (
              <div key={b.taskId} className="bg-white border border-amber-200 rounded-lg p-3 text-xs">
                <div className="font-semibold text-slate-900">
                  {b.orderId} · {b.stageName} ({b.workCenter})
                </div>
                <ul className="list-disc list-inside text-rose-700 mt-1">
                  {b.blockers.map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Gantt-Style Critical Path & Production Tasks */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <Factory className="w-4 h-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-slate-900">Production Schedule & Gantt Progress</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Stage & Work Center</th>
                <th className="px-4 py-3">Window</th>
                <th className="px-4 py-3 w-48">Progress</th>
                <th className="px-4 py-3">Status</th>
                {canEdit && <th className="px-4 py-3 text-right">Control</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.tasks.map((t) => (
                <tr key={t._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{t.taskId}</td>
                  <td className="px-4 py-3 font-mono text-xs">{t.order?.orderId || '-'}</td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-medium text-slate-900">{t.stageName}</div>
                    <div className="text-slate-500">{t.workCenter} {t.dependsOn ? `· Dep: ${t.dependsOn}` : ''}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {new Date(t.startDate).toLocaleDateString()} → {new Date(t.endDate).toLocaleDateString()} ({t.durationDays}d)
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-indigo-600" style={{ width: `${t.progressPct}%` }} />
                      </div>
                      <span className="text-xs font-medium w-9 text-right">{t.progressPct}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3"><StatusBadge value={t.status} /></td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                      <button
                        onClick={() => updateTask(t._id, { status: 'IN_PROGRESS', progressPct: 50 })}
                        className="px-2 py-1 text-xs bg-blue-50 text-blue-700 rounded hover:bg-blue-100"
                      >
                        50%
                      </button>
                      <button
                        onClick={() =>
                          updateTask(t._id, {
                            status: 'BLOCKED',
                            delayDays: 3,
                            blockerReason: 'Simulated production line bottleneck (+3d)',
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-amber-50 text-amber-700 rounded hover:bg-amber-100"
                      >
                        <Clock className="w-3 h-3" />
                        Delay +3d
                      </button>
                      <button
                        onClick={() => updateTask(t._id, { status: 'COMPLETED', progressPct: 100 })}
                        className="px-2 py-1 text-xs bg-emerald-50 text-emerald-700 rounded hover:bg-emerald-100"
                      >
                        Done
                      </button>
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
