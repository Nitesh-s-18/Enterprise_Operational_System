import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  BarChart,
  Bar,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { api } from '../components/api.js';
import { useSyncRefresh } from '../context/SocketContext.jsx';

export function ReportsPage() {
  const [report, setReport] = useState(null);
  const [dash, setDash] = useState(null);

  const loadReports = async () => {
    const [repRes, dashRes] = await Promise.all([
      api.get('/dashboard/analytics'),
      api.get('/dashboard/summary'),
    ]);
    setReport(repRes.data);
    setDash(dashRes.data);
  };

  useEffect(() => {
    loadReports();
  }, []);

  useSyncRefresh(['dashboard:updated', 'approval:approved', 'approval:rejected', 'finance:anomaly'], loadReports);

  if (!report || !dash) return <div className="p-6 text-sm text-slate-500">Computing AI & statistical evaluation metrics...</div>;

  const firstForecast = report.demandForecasts[0];
  const forecastSeries = (firstForecast?.history || []).map((val, idx) => ({
    month: `M-${6 - idx}`,
    actual: val,
    maForecast: firstForecast.movingAverageForecast,
    esForecast: firstForecast.exponentialSmoothingForecast,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Reports & Statistical AI Evaluation</h1>
        <p className="text-sm text-slate-500">Demand forecast MAPE, anomaly precision/recall, approval escalation share & vendor performance</p>
      </div>

      {/* Model Quality KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Anomaly Precision / Recall</div>
          <div className="text-2xl font-bold text-indigo-700 mt-1">
            {Math.round(report.anomalyEvaluation.precision * 100)}% / {Math.round(report.anomalyEvaluation.recall * 100)}%
          </div>
          <div className="text-xs text-slate-500 mt-1">
            TP: {report.anomalyEvaluation.tp} · FP: {report.anomalyEvaluation.fp} · FN: {report.anomalyEvaluation.fn}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Auto-Approved vs Escalated</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {report.approvalDistribution.autoApprovedPct}% / {report.approvalDistribution.escalatedPct}%
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Auto: {report.approvalDistribution.autoApprovedCount} · Human: {report.approvalDistribution.escalatedCount}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Avg Agent Response Time</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{report.performance.avgAgentResponseMs} ms</div>
          <div className="text-xs text-slate-500 mt-1">Across {report.performance.totalAgentRuns} executions</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Enterprise OTIF Rate</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{report.performance.otifRatePct}%</div>
          <div className="text-xs text-slate-500 mt-1">On-Time-In-Full delivery performance</div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">
            6-Month Consumption & Forecast ({firstForecast?.materialId})
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={forecastSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="actual" name="Actual Usage" stroke="#4f46e5" strokeWidth={2} />
                <Line type="monotone" dataKey="esForecast" name="Exp. Smoothing" stroke="#10b981" strokeDasharray="5 5" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Vendor On-Time Delivery Performance (%)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dash.charts.vendorPerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="onTimeRatePct" name="On-Time %" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Material Demand Forecast & MAPE Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-slate-900">Demand Forecast & MAPE Benchmark by Material</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Material</th>
                <th className="px-4 py-3 text-right">Moving Avg</th>
                <th className="px-4 py-3 text-right">MA MAPE</th>
                <th className="px-4 py-3 text-right">Exp Smoothing</th>
                <th className="px-4 py-3 text-right">ES MAPE</th>
                <th className="px-4 py-3 text-right">Recommended Forecast</th>
                <th className="px-4 py-3">Trend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.demandForecasts.map((f) => (
                <tr key={f.materialId} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs font-semibold">{f.materialId}</span> · {f.name}
                  </td>
                  <td className="px-4 py-3 text-right">{f.movingAverageForecast}</td>
                  <td className="px-4 py-3 text-right text-xs text-slate-600">{f.mapeMovingAvg}%</td>
                  <td className="px-4 py-3 text-right">{f.exponentialSmoothingForecast}</td>
                  <td className="px-4 py-3 text-right text-xs text-slate-600">{f.mapeExpSmoothing}%</td>
                  <td className="px-4 py-3 text-right font-bold text-indigo-700">{f.recommendedForecast}</td>
                  <td className="px-4 py-3 text-xs font-medium">{f.trend}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
