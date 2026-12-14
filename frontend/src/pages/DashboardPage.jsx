import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  ShoppingCart,
  Clock,
  AlertTriangle,
  Package,
  IndianRupee,
  Flag,
  Bot,
  Sparkles,
  RefreshCw,
  Play,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Users,
  Settings,
  Eye,
  Landmark,
} from 'lucide-react';
import { api } from '../components/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSyncRefresh } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

const PIE_COLORS = ['#6366f1', '#f59e0b', '#10b981', '#0ea5e9', '#ef4444', '#64748b'];

const USE_CASE_PRESETS = [
  'ABC Technologies requires 350 laptops within 12 days.',
  'Horizon Aero Systems requires 40 edge servers within 6 days.',
  'Nexus Retail Ltd requires 150 gateways within 14 days.',
];

export function DashboardPage() {
  const { user } = useAuth();
  const canLaunch = ['ADMIN', 'MANAGER'].includes(user?.role);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Illustrative Use Case Launcher State
  const [demoPrompt, setDemoPrompt] = useState(USE_CASE_PRESETS[0]);
  const [runningDemo, setRunningDemo] = useState(false);
  const [demoResult, setDemoResult] = useState(null);
  const [demoError, setDemoError] = useState('');

  const loadDashboard = async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await api.get('/dashboard/summary');
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  useSyncRefresh(
    [
      'dashboard:updated',
      'order:created',
      'order:updated',
      'inventory:updated',
      'approval:approved',
      'approval:rejected',
      'shipment:updated',
      'finance:anomaly',
      'operations:updated',
    ],
    () => loadDashboard(true)
  );

  const runUseCaseDemo = async (e) => {
    e.preventDefault();
    if (!demoPrompt.trim()) return;
    setRunningDemo(true);
    setDemoError('');
    setDemoResult(null);
    try {
      const { data: res } = await api.post('/orders/parse-nl', {
        prompt: demoPrompt,
        autoOrchestrate: true,
      });
      // Fetch full synchronized details (POs, shipments, approvals) for the created order
      const detail = await api.get(`/orders/${res.order._id}`);
      setDemoResult(detail.data);
      await loadDashboard(true);
    } catch (err) {
      setDemoError(err.response?.data?.error || 'Workflow execution failed');
    } finally {
      setRunningDemo(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-slate-500">Loading live enterprise telemetry...</div>;
  }

  if (error) {
    return (
      <div className="p-6 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-700">
        {error}
      </div>
    );
  }

  const { kpis, charts, recentLogs, insights } = data;
  const role = user?.role || 'VIEWER';

  const ROLE_HEADER = {
    ADMIN: {
      title: 'Administrator Control Plane',
      subtitle: 'Full system governance, multi-agent orchestration, user management & threshold configuration',
    },
    MANAGER: {
      title: 'Operations & Order Manager Workspace',
      subtitle: 'Create customer orders, monitor inventory & shipments, and approve ₹20,000–₹60,000 POs',
    },
    DIRECTOR: {
      title: 'Executive Risk & Finance Command',
      subtitle: 'Enterprise performance oversight, high-risk anomaly review & ≥ ₹60,000 approvals',
    },
    VIEWER: {
      title: 'Enterprise Operations Observer (Read-Only)',
      subtitle: 'Monitor live KPIs, AI metrics, and multi-agent activity logs without modifying records',
    },
  }[role];

  const allKpis = {
    openOrders: { label: 'Open Orders', value: kpis.openOrders, sub: `${kpis.totalOrders} total`, icon: ShoppingCart, color: 'text-indigo-700', link: role === 'DIRECTOR' || role === 'VIEWER' ? '/agents' : '/orders' },
    pendingApprovals: { label: 'Pending Approvals', value: kpis.pendingApprovals, sub: role === 'DIRECTOR' ? 'High-risk / ≥ ₹60k' : 'Human gate', icon: AlertTriangle, color: 'text-amber-700', link: role === 'VIEWER' ? '/agents' : '/approvals' },
    atRiskDelayed: { label: 'At-Risk / Delayed', value: kpis.atRiskOrders + kpis.delayedOrders, sub: `${kpis.delayedOrders} delayed`, icon: Clock, color: 'text-rose-700', link: role === 'VIEWER' ? '/reports' : '/operations' },
    lowStock: { label: 'Low Stock Alerts', value: kpis.lowStockAlerts, sub: `₹${Number(kpis.inventoryValue).toLocaleString('en-IN')} stock`, icon: Package, color: 'text-amber-700', link: role === 'ADMIN' || role === 'MANAGER' ? '/inventory' : '/agents' },
    exposure: { label: 'Payables Exposure', value: `₹${Number(kpis.outstandingPayments).toLocaleString('en-IN')}`, sub: `${kpis.flaggedTransactions} flagged`, icon: IndianRupee, color: 'text-slate-900', link: role === 'ADMIN' || role === 'DIRECTOR' ? '/finance' : '/agents' },
    flagged: { label: 'Flagged Anomalies', value: kpis.flaggedTransactions, sub: 'Finance risk alerts', icon: Flag, color: 'text-rose-700', link: role === 'ADMIN' || role === 'DIRECTOR' ? '/finance' : '/agents' },
    completedOrders: { label: 'Completed Orders', value: kpis.completedOrders, sub: 'Delivered in full', icon: CheckCircle2, color: 'text-emerald-700', link: '/reports' },
    agents: { label: 'Active AI Agents', value: `${kpis.activeAiAgents} / 6`, sub: 'LangGraph ready', icon: Bot, color: 'text-emerald-700', link: '/agents' },
  };

  const coreKpis =
    role === 'DIRECTOR'
      ? [allKpis.pendingApprovals, allKpis.exposure, allKpis.flagged, allKpis.atRiskDelayed, allKpis.completedOrders, allKpis.agents]
      : role === 'VIEWER'
        ? [allKpis.openOrders, allKpis.completedOrders, allKpis.atRiskDelayed, allKpis.lowStock, allKpis.flagged, allKpis.agents]
        : [allKpis.openOrders, allKpis.pendingApprovals, allKpis.atRiskDelayed, allKpis.lowStock, allKpis.exposure, allKpis.agents];

  const demoOrder = demoResult?.order;
  const demoShortages = (demoOrder?.bomSnapshot || []).filter((b) => b.shortageQty > 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{ROLE_HEADER.title}</h1>
          <p className="text-sm text-slate-500">{ROLE_HEADER.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          {role === 'ADMIN' && (
            <>
              <Link to="/users" className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700">
                <Users className="w-3.5 h-3.5" /> Users
              </Link>
              <Link to="/settings" className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700">
                <Settings className="w-3.5 h-3.5" /> Settings
              </Link>
            </>
          )}
          <Link
            to="/architecture"
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700"
          >
            Where AI Is Used →
          </Link>
          <button
            onClick={() => loadDashboard(false)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Role-Specific Primary Action Card */}
      {canLaunch && (
      <div className="bg-white border border-indigo-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Illustrative Use Case: Run 6-Step Multi-Agent Order Workflow
            </h2>
          </div>
          <span className="text-[11px] text-slate-500">
            Order → Inventory → Procurement → Transport → Finance &amp; Operations → Human Approval
          </span>
        </div>

        <form onSubmit={runUseCaseDemo} className="flex flex-col sm:flex-row gap-2.5">
          <input
            value={demoPrompt}
            onChange={(e) => setDemoPrompt(e.target.value)}
            disabled={runningDemo}
            placeholder='e.g. "ABC Technologies requires 350 laptops within 12 days."'
            className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <button
            type="submit"
            disabled={runningDemo}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg disabled:opacity-60 whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            {runningDemo ? 'Running 6 Agents...' : 'Run Multi-Agent Workflow'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-slate-500">Presets:</span>
          {USE_CASE_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setDemoPrompt(preset)}
              className="px-2.5 py-1 text-[11px] rounded-full bg-slate-50 border border-slate-200 hover:border-indigo-300 text-slate-700 transition-colors"
            >
              {preset}
            </button>
          ))}
        </div>

        {demoError && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {demoError}
          </div>
        )}

        {demoOrder && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Workflow Completed for <span className="font-mono">{demoOrder.orderId}</span> ({demoOrder.quantity}x{' '}
                  {demoOrder.productName})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge value={demoOrder.status} />
                <StatusBadge value={demoOrder.operationsStatus} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <div className="font-semibold text-slate-700">1–2. Materials &amp; Inventory</div>
                <div className="text-slate-600 mt-0.5">
                  {demoOrder.bomSnapshot?.length || 0} BOM items checked ·{' '}
                  <span className={demoShortages.length ? 'text-rose-600 font-semibold' : 'text-emerald-600 font-semibold'}>
                    {demoShortages.length} shortage(s)
                  </span>
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <div className="font-semibold text-slate-700">3–4. Procurement &amp; Delivery</div>
                <div className="text-slate-600 mt-0.5">
                  {demoResult.purchaseOrders?.length || 0} draft PO(s) · {demoResult.shipments?.length || 0} shipment plan(s)
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <div className="font-semibold text-slate-700">5–6. Operations &amp; Approval</div>
                <div className="text-slate-600 mt-0.5">
                  Slack: {demoOrder.slackDays ?? '-'}d · {demoResult.approvals?.length || 0} approval record(s)
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-700">{demoOrder.managementSummary}</p>

            <div className="flex flex-wrap gap-3 text-xs font-medium">
              <Link to="/approvals" className="inline-flex items-center gap-1 text-indigo-600 hover:underline">
                Review in Approval Centre <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link to="/agents" className="inline-flex items-center gap-1 text-indigo-600 hover:underline">
                Inspect Agent Activity Log <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </div>
      )}

      {role === 'DIRECTOR' && (
        <div className="bg-white border border-amber-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-700 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Director Authorization &amp; Financial Risk Desk</h2>
              <p className="text-xs text-slate-600 mt-1">
                {kpis.pendingApprovals} pending request(s) and {kpis.flaggedTransactions} financial anomaly flag(s) across ₹
                {Number(kpis.outstandingPayments).toLocaleString('en-IN')} open payables exposure.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/approvals" className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg">
              <ShieldCheck className="w-4 h-4" /> Review Director Approvals
            </Link>
            <Link to="/finance" className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50">
              <Landmark className="w-4 h-4" /> Inspect Anomalies
            </Link>
          </div>
        </div>
      )}

      {role === 'VIEWER' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
              <Eye className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-800">Read-Only Observer Mode</div>
              <p className="text-xs text-slate-600">
                Your VIEWER account has live visibility into enterprise KPIs, AI evaluation reports, and agent activity logs. Order creation and approvals are restricted.
              </p>
            </div>
          </div>
          <Link to="/reports" className="px-3 py-1.5 text-xs font-semibold bg-indigo-600 text-white rounded-lg">
            View AI Metrics →
          </Link>
        </div>
      )}

      {/* Executive AI Insights Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-start gap-3">
        <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600 shrink-0">
          <Bot className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
              Orchestrator Status Summary
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {insights.provider}
            </span>
          </div>
          <p className="text-sm text-slate-700 mt-1 whitespace-pre-line">{insights.text}</p>
        </div>
      </div>

      {/* 6 High-Signal Core KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {coreKpis.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.link}
              className="bg-white border border-slate-200 rounded-xl p-4 hover:border-indigo-300 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <Icon className="w-4 h-4 text-slate-400" />
              </div>
              <div className={`text-xl font-bold mt-2 ${card.color}`}>{card.value}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{card.sub}</div>
            </Link>
          );
        })}
      </div>

      {/* 3 Focused Operational Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Order Pipeline Status</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={charts.orderDistribution} dataKey="count" nameKey="status" cx="50%" cy="50%" outerRadius={72} label>
                  {charts.orderDistribution.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Inventory vs Reorder Level</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.inventoryChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="materialId" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="available" name="Available" fill="#6366f1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="reorderLevel" name="Reorder" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Multi-Agent Executions</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.agentActivity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="agent" tick={{ fontSize: 9 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="completed" name="Completed" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="failed" name="Failed" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Live Agent Activity Feed */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Recent Agent Activity Log</h2>
          <Link to="/agents" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
            View Full Log →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Agent</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Level</th>
                <th className="px-4 py-3">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentLogs.slice(0, 8).map((log) => (
                <tr key={log._id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 text-xs text-slate-500 whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-700">{log.orderIdCode}</td>
                  <td className="px-4 py-2.5 font-semibold text-xs text-indigo-700">{log.agentName}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-700">{log.action}</td>
                  <td className="px-4 py-2.5">
                    <StatusBadge value={log.level} />
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{log.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
