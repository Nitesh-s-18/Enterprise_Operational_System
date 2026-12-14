import { useEffect, useState } from 'react';
import { Bot, RefreshCw, Activity } from 'lucide-react';
import { api } from '../components/api.js';
import { useSyncRefresh } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function AgentMonitoringPage() {
  const [data, setData] = useState({ agents: [], logs: [] });
  const [agentFilter, setAgentFilter] = useState('');
  const [orderFilter, setOrderFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadMonitoring = async () => {
    setLoading(true);
    try {
      const res = await api.get('/agents/monitoring', {
        params: {
          agentName: agentFilter || undefined,
          orderIdCode: orderFilter || undefined,
          level: levelFilter || undefined,
        },
      });
      setData(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMonitoring();
  }, [agentFilter, levelFilter]);

  useSyncRefresh(
    ['agent:started', 'agent:completed', 'agent:failed', 'order:created', 'order:updated', 'approval:approved', 'approval:rejected', 'shipment:updated', 'operations:updated'],
    loadMonitoring
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Multi-Agent Monitoring & Execution Logs</h1>
          <p className="text-sm text-slate-500">Live status, completion counts, execution latency, and inter-agent communication log</p>
        </div>
        <button
          onClick={loadMonitoring}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh Telemetry
        </button>
      </div>

      {/* 6 Agent Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.agents.map((ag) => (
          <div key={ag.name} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">{ag.title}</div>
                  <div className="text-[11px] text-slate-500">{ag.role}</div>
                </div>
              </div>
              <StatusBadge value={ag.status} />
            </div>

            <div className="text-xs text-slate-700 bg-slate-50 rounded-lg p-2.5 border border-slate-100">
              <span className="font-semibold text-slate-500">Current: </span>
              {ag.currentActivity}
            </div>

            <div className="grid grid-cols-3 gap-2 text-center pt-1">
              <div className="bg-emerald-50/70 rounded-lg p-2">
                <div className="text-xs text-slate-500">Completed</div>
                <div className="text-base font-bold text-emerald-700">{ag.tasksCompleted}</div>
              </div>
              <div className="bg-rose-50/70 rounded-lg p-2">
                <div className="text-xs text-slate-500">Failed</div>
                <div className="text-base font-bold text-rose-700">{ag.failedTasks}</div>
              </div>
              <div className="bg-slate-50 rounded-lg p-2">
                <div className="text-xs text-slate-500">Avg Latency</div>
                <div className="text-base font-bold text-slate-800">{ag.avgDurationMs} ms</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Communication & Execution Audit Log */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">Agent Execution & Communication History</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={orderFilter}
              onChange={(e) => setOrderFilter(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadMonitoring()}
              placeholder="Filter Order ID..."
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg w-36"
            />
            <select
              value={agentFilter}
              onChange={(e) => setAgentFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Agents</option>
              <option value="ORCHESTRATOR">ORCHESTRATOR</option>
              <option value="INVENTORY">INVENTORY</option>
              <option value="PROCUREMENT">PROCUREMENT</option>
              <option value="TRANSPORT">TRANSPORT</option>
              <option value="FINANCE">FINANCE</option>
              <option value="OPERATIONS">OPERATIONS</option>
              <option value="APPROVAL">APPROVAL</option>
            </select>
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Levels</option>
              <option value="INFO">INFO</option>
              <option value="SUCCESS">SUCCESS</option>
              <option value="WARN">WARN</option>
              <option value="ERROR">ERROR</option>
            </select>
            <button onClick={loadMonitoring} className="px-3 py-1.5 text-xs font-medium bg-slate-100 rounded-lg">
              Apply
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Agent</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Level</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-xs text-slate-500">
                    Loading logs...
                  </td>
                </tr>
              ) : (
                data.logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold">{log.orderIdCode}</td>
                    <td className="px-4 py-2.5 text-xs font-bold text-indigo-700">{log.agentName}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">{log.action}</td>
                    <td className="px-4 py-2.5"><StatusBadge value={log.level} /></td>
                    <td className="px-4 py-2.5 text-xs text-slate-500">{log.durationMs || 0} ms</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{log.detail}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
