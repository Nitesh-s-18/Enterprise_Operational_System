import { useEffect, useState } from 'react';
import { Settings as SettingsIcon, Save } from 'lucide-react';
import { api } from '../../components/api.js';
import { useAuth } from '../../context/AuthContext.jsx';

export function SettingsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [form, setForm] = useState(null);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/agents/settings');
        setForm(data.settings);
      } catch (err) {
        setError(err.response?.data?.error || 'Failed to load settings');
      }
    })();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSavedMsg('');
    setError('');
    try {
      const { data } = await api.put('/agents/settings', {
        autoApproveThreshold: Number(form.autoApproveThreshold),
        directorApproveThreshold: Number(form.directorApproveThreshold),
        openExposureCap: Number(form.openExposureCap),
        priceAnomalyPctThreshold: Number(form.priceAnomalyPctThreshold),
        zScoreThreshold: Number(form.zScoreThreshold),
        safetyStockZ: Number(form.safetyStockZ),
        geminiEnabled: Boolean(form.geminiEnabled),
        companyName: form.companyName,
      });
      setForm(data.settings);
      setSavedMsg('Enterprise policy thresholds updated.');
    } catch (err) {
      setError(err.response?.data?.error || 'Only ADMIN can modify settings');
    }
  };

  if (!form) return <div className="p-6 text-sm text-slate-500">Loading system settings...</div>;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">System & Governance Settings</h1>
        <p className="text-sm text-slate-500">Configure approval thresholds, anomaly caps, safety stock Z-score, and Gemini integration</p>
      </div>

      {error && <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-lg">{error}</div>}
      {savedMsg && <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 rounded-lg">{savedMsg}</div>}

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 pb-2 border-b border-slate-200">
          <SettingsIcon className="w-4 h-4 text-indigo-600" />
          <span>Agent Policy & Threshold Configuration</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Enterprise Name</label>
            <input disabled={!isAdmin} value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Auto-Approve Threshold (₹)</label>
            <input type="number" disabled={!isAdmin} value={form.autoApproveThreshold} onChange={(e) => setForm({ ...form, autoApproveThreshold: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Director Approval Threshold (₹)</label>
            <input type="number" disabled={!isAdmin} value={form.directorApproveThreshold} onChange={(e) => setForm({ ...form, directorApproveThreshold: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Open Payables Exposure Cap (₹)</label>
            <input type="number" disabled={!isAdmin} value={form.openExposureCap} onChange={(e) => setForm({ ...form, openExposureCap: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Price Anomaly Threshold (%)</label>
            <input type="number" disabled={!isAdmin} value={form.priceAnomalyPctThreshold} onChange={(e) => setForm({ ...form, priceAnomalyPctThreshold: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Statistical Z-Score Outlier Threshold</label>
            <input type="number" step="0.1" disabled={!isAdmin} value={form.zScoreThreshold} onChange={(e) => setForm({ ...form, zScoreThreshold: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50" />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-700 pt-2">
          <input
            type="checkbox"
            disabled={!isAdmin}
            checked={Boolean(form.geminiEnabled)}
            onChange={(e) => setForm({ ...form, geminiEnabled: e.target.checked })}
          />
          <span>Enable Google Gemini LLM explanations & NL order parsing (falls back automatically to deterministic rules when offline)</span>
        </label>

        {isAdmin && (
          <div className="pt-2 flex justify-end">
            <button type="submit" className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg">
              <Save className="w-4 h-4" />
              Save Settings
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
