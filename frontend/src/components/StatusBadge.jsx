const VARIANT_MAP = {
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ON_TRACK: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  AUTO_APPROVED: 'bg-teal-50 text-teal-700 border-teal-200',
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SETTLED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  VALIDATED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  AVAILABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DELIVERED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SUCCESS: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  MATCHED: 'bg-emerald-50 text-emerald-700 border-emerald-200',

  Received: 'bg-slate-100 text-slate-700 border-slate-200',
  'Awaiting Approval': 'bg-amber-50 text-amber-700 border-amber-200',
  'Materials Ordered': 'bg-sky-50 text-sky-700 border-sky-200',
  'Ready for Production': 'bg-sky-50 text-sky-700 border-sky-200',
  'In Production': 'bg-blue-50 text-blue-700 border-blue-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  PENDING_APPROVAL: 'bg-amber-50 text-amber-700 border-amber-200',
  RUNNING: 'bg-blue-50 text-blue-700 border-blue-200',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 border-blue-200',
  IN_TRANSIT: 'bg-sky-50 text-sky-700 border-sky-200',
  PLANNED: 'bg-sky-50 text-sky-700 border-sky-200',
  SCHEDULED: 'bg-sky-50 text-sky-700 border-sky-200',
  ORDERED: 'bg-sky-50 text-sky-700 border-sky-200',
  INFO: 'bg-sky-50 text-sky-700 border-sky-200',
  MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
  LOW: 'bg-slate-100 text-slate-700 border-slate-200',
  IDLE: 'bg-slate-100 text-slate-600 border-slate-200',

  AT_RISK: 'bg-amber-50 text-amber-700 border-amber-200',
  ON_HOLD: 'bg-amber-50 text-amber-700 border-amber-200',
  MODIFICATION_REQUESTED: 'bg-orange-50 text-orange-700 border-orange-200',
  WARN: 'bg-amber-50 text-amber-700 border-amber-200',
  HIGH: 'bg-orange-50 text-orange-700 border-orange-200',

  DELAYED: 'bg-rose-50 text-rose-700 border-rose-200',
  FLAGGED: 'bg-rose-50 text-rose-700 border-rose-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
  OVERDUE: 'bg-rose-50 text-rose-700 border-rose-200',
  BLOCKED: 'bg-rose-50 text-rose-700 border-rose-200',
  FAILED: 'bg-rose-50 text-rose-700 border-rose-200',
  ERROR: 'bg-rose-50 text-rose-700 border-rose-200',
  CRITICAL: 'bg-rose-100 text-rose-800 border-rose-300',
  MISMATCH: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function StatusBadge({ value, className = '' }) {
  const style = VARIANT_MAP[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${style} ${className}`}
    >
      {String(value || 'N/A').replace(/_/g, ' ')}
    </span>
  );
}
