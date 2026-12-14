import { useEffect, useState } from 'react';
import { ShieldCheck, Check, X, MessageSquareWarning } from 'lucide-react';
import { api } from '../components/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSyncRefresh } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { Modal } from '../components/Modal.jsx';

export function ApprovalsPage() {
  const { user } = useAuth();
  const [approvals, setApprovals] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [onlyMyTier, setOnlyMyTier] = useState(() => ['MANAGER', 'DIRECTOR'].includes(user?.role));
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [modalState, setModalState] = useState(null); // { approval, action }
  const [reason, setReason] = useState('');
  const [switchNextVendor, setSwitchNextVendor] = useState(true);

  const loadApprovals = async () => {
    try {
      const { data } = await api.get('/approvals', {
        params: { status: statusFilter || undefined },
      });
      setApprovals(data.approvals || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load approvals');
    }
  };

  useEffect(() => {
    loadApprovals();
  }, [statusFilter]);

  useSyncRefresh(['approval:requested', 'approval:approved', 'approval:rejected', 'finance:anomaly', 'purchase:created'], loadApprovals);

  const canActOn = (apr) => {
    if (!user || user.role === 'VIEWER') return false;
    if (apr.status !== 'PENDING' && apr.status !== 'MODIFICATION_REQUESTED') return false;
    if (user.role === 'ADMIN') return true;
    if (apr.requiredRole === 'DIRECTOR') return user.role === 'DIRECTOR';
    if (apr.requiredRole === 'MANAGER') return ['MANAGER', 'DIRECTOR'].includes(user.role);
    return false;
  };

  const submitDecision = async (e) => {
    e.preventDefault();
    setError('');
    setBanner('');
    try {
      const { data } = await api.post(`/approvals/${modalState.approval._id}/decide`, {
        action: modalState.action,
        reason,
        switchToNextBestVendor: modalState.action === 'REJECT' ? switchNextVendor : false,
      });

      let msg = `${modalState.approval.approvalId} marked ${data.approval.status}.`;
      if (data.nextBestProposal?.available) {
        msg += ` Next-best vendor proposed: ${data.nextBestProposal.nextBest.supplierName} (score ${data.nextBestProposal.nextBest.weightedScore}).`;
      }
      setBanner(msg);
      setModalState(null);
      setReason('');
      await loadApprovals();
    } catch (err) {
      setError(err.response?.data?.error || 'Decision failed');
      setModalState(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Human Approval Centre</h1>
          <p className="text-sm text-slate-500">
            {user?.role === 'MANAGER'
              ? 'Manager Authority: Purchase requests ₹20,000 to < ₹60,000 (without finance flags)'
              : user?.role === 'DIRECTOR'
                ? 'Director Authority: ≥ ₹60,000 purchases & Finance-flagged high-risk approvals'
                : 'Policy thresholds: < ₹20k Auto-Approved · ₹20k–₹60k Manager · ≥ ₹60k or Finance-Flagged Director'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {['MANAGER', 'DIRECTOR'].includes(user?.role) && (
            <button
              type="button"
              onClick={() => setOnlyMyTier((v) => !v)}
              className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                onlyMyTier
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {onlyMyTier ? `Showing ${user.role} Scope` : 'Show All Tiers'}
            </button>
          )}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Requests</option>
            <option value="PENDING">Pending Only</option>
            <option value="APPROVED">Approved</option>
            <option value="AUTO_APPROVED">Auto-Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="MODIFICATION_REQUESTED">Modification Requested</option>
          </select>
        </div>
      </div>

      {error && <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-lg">{error}</div>}
      {banner && <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 rounded-lg">{banner}</div>}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Approval ID</th>
                <th className="px-4 py-3">Order / PO</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-4 py-3">Required Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Decision By / Flags</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {approvals
                .filter((apr) => {
                  if (!onlyMyTier) return true;
                  if (user?.role === 'MANAGER') return apr.requiredRole === 'MANAGER';
                  if (user?.role === 'DIRECTOR') return apr.requiredRole === 'DIRECTOR';
                  return true;
                })
                .map((apr) => {
                const actionable = canActOn(apr);
                return (
                  <tr key={apr._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{apr.approvalId}</td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-mono font-semibold">{apr.order?.orderId || '-'}</div>
                      <div className="text-slate-500">
                        {apr.purchaseOrder?.poNumber || '-'} · {apr.purchaseOrder?.supplier?.name || ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">₹{Number(apr.amount).toLocaleString('en-IN')}</td>
                    <td className="px-4 py-3"><StatusBadge value={apr.riskLevel} /></td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-xs font-semibold text-slate-800">
                        {apr.requiredRole}
                      </span>
                    </td>
                    <td className="px-4 py-3"><StatusBadge value={apr.status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-xs">
                      {apr.decisionByName ? (
                        <div>
                          <span className="font-medium text-slate-800">{apr.decisionByName}</span>
                          {apr.rejectionReason && <div className="text-rose-600">{apr.rejectionReason}</div>}
                        </div>
                      ) : apr.flagSummary?.length ? (
                        <div className="text-rose-700">{apr.flagSummary.join('; ')}</div>
                      ) : (
                        'Awaiting review'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      {actionable ? (
                        <>
                          <button
                            onClick={() => setModalState({ approval: apr, action: 'APPROVE' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-md"
                          >
                            <Check className="w-3 h-3" />
                            Approve
                          </button>
                          <button
                            onClick={() => setModalState({ approval: apr, action: 'REJECT' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-md"
                          >
                            <X className="w-3 h-3" />
                            Reject
                          </button>
                          <button
                            onClick={() => setModalState({ approval: apr, action: 'REQUEST_MODIFICATION' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white rounded-md"
                          >
                            <MessageSquareWarning className="w-3 h-3" />
                            Modify
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-slate-400 inline-flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {apr.status === 'PENDING' ? `Needs ${apr.requiredRole}` : 'Closed'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirmation Decision Modal */}
      <Modal
        open={Boolean(modalState)}
        onClose={() => setModalState(null)}
        title={`Confirm ${modalState?.action?.replace('_', ' ') || ''}: ${modalState?.approval?.approvalId || ''}`}
      >
        {modalState && (
          <form onSubmit={submitDecision} className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
              <div>Amount: <span className="font-bold">₹{Number(modalState.approval.amount).toLocaleString('en-IN')}</span></div>
              <div>Risk Tier: <StatusBadge value={modalState.approval.riskLevel} /></div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {modalState.action === 'APPROVE' ? 'Authorization Note (optional)' : 'Reason / Instructions'}
              </label>
              <textarea
                rows={3}
                required={modalState.action !== 'APPROVE'}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Enter audit decision rationale..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            {modalState.action === 'REJECT' && (
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={switchNextVendor}
                  onChange={(e) => setSwitchNextVendor(e.target.checked)}
                />
                <span>Ask Procurement Agent to propose the next-best alternative vendor</span>
              </label>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalState(null)} className="px-4 py-2 text-sm text-slate-600 rounded-lg hover:bg-slate-100">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg">
                Confirm Decision
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
