import { useGlassTheme } from '../context/ThemeContext.jsx';

const DARK_VARIANTS = {
  Completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  COMPLETED: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  ON_TRACK: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  APPROVED: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  AUTO_APPROVED: 'bg-teal-500/15 text-teal-300 border-teal-400/30',
  PAID: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  SETTLED: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  VALIDATED: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  AVAILABLE: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  DELIVERED: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  SUCCESS: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  MATCHED: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',

  Received: 'bg-white/10 text-slate-200 border-white/15',
  'Awaiting Approval': 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  'Materials Ordered': 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30',
  'Ready for Production': 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  'In Production': 'bg-blue-500/15 text-blue-300 border-blue-400/30',
  PENDING: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  PENDING_APPROVAL: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  RUNNING: 'bg-blue-500/20 text-blue-300 border-blue-400/30',
  IN_PROGRESS: 'bg-blue-500/20 text-blue-300 border-blue-400/30',
  IN_TRANSIT: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30',
  PLANNED: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  SCHEDULED: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  ORDERED: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30',
  INFO: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  MEDIUM: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  LOW: 'bg-white/10 text-slate-300 border-white/15',
  IDLE: 'bg-white/10 text-slate-300 border-white/15',

  AT_RISK: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  ON_HOLD: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  MODIFICATION_REQUESTED: 'bg-orange-500/15 text-orange-300 border-orange-400/30',
  WARN: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  HIGH: 'bg-orange-500/15 text-orange-300 border-orange-400/30',

  DELAYED: 'bg-rose-500/20 text-rose-300 border-rose-400/35',
  FLAGGED: 'bg-rose-500/20 text-rose-300 border-rose-400/35',
  REJECTED: 'bg-rose-500/20 text-rose-300 border-rose-400/35',
  OVERDUE: 'bg-rose-500/20 text-rose-300 border-rose-400/35',
  BLOCKED: 'bg-rose-500/20 text-rose-300 border-rose-400/35',
  FAILED: 'bg-rose-500/20 text-rose-300 border-rose-400/35',
  ERROR: 'bg-rose-500/20 text-rose-300 border-rose-400/35',
  CRITICAL: 'bg-rose-500/25 text-rose-200 border-rose-400/45',
  MISMATCH: 'bg-rose-500/20 text-rose-300 border-rose-400/35',
};

const LIGHT_VARIANTS = {
  Completed: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  COMPLETED: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  ON_TRACK: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  APPROVED: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  AUTO_APPROVED: 'bg-teal-500/15 text-teal-700 border-teal-500/30',
  PAID: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  SETTLED: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  VALIDATED: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  AVAILABLE: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  DELIVERED: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  SUCCESS: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  MATCHED: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',

  Received: 'bg-slate-500/10 text-slate-700 border-slate-400/30',
  'Awaiting Approval': 'bg-amber-500/15 text-amber-800 border-amber-500/30',
  'Materials Ordered': 'bg-indigo-500/15 text-indigo-700 border-indigo-500/30',
  'Ready for Production': 'bg-sky-500/15 text-sky-700 border-sky-500/30',
  'In Production': 'bg-blue-500/15 text-blue-700 border-blue-500/30',
  PENDING: 'bg-amber-500/15 text-amber-800 border-amber-500/30',
  PENDING_APPROVAL: 'bg-amber-500/15 text-amber-800 border-amber-500/30',
  RUNNING: 'bg-blue-500/15 text-blue-700 border-blue-500/30',
  IN_PROGRESS: 'bg-blue-500/15 text-blue-700 border-blue-500/30',
  IN_TRANSIT: 'bg-indigo-500/15 text-indigo-700 border-indigo-500/30',
  PLANNED: 'bg-sky-500/15 text-sky-700 border-sky-500/30',
  SCHEDULED: 'bg-sky-500/15 text-sky-700 border-sky-500/30',
  ORDERED: 'bg-indigo-500/15 text-indigo-700 border-indigo-500/30',
  INFO: 'bg-sky-500/15 text-sky-700 border-sky-500/30',
  MEDIUM: 'bg-amber-500/15 text-amber-800 border-amber-500/30',
  LOW: 'bg-slate-500/10 text-slate-700 border-slate-400/30',
  IDLE: 'bg-slate-500/10 text-slate-600 border-slate-400/30',

  AT_RISK: 'bg-amber-500/15 text-amber-800 border-amber-500/30',
  ON_HOLD: 'bg-amber-500/15 text-amber-800 border-amber-500/30',
  MODIFICATION_REQUESTED: 'bg-orange-500/15 text-orange-800 border-orange-500/30',
  WARN: 'bg-amber-500/15 text-amber-800 border-amber-500/30',
  HIGH: 'bg-orange-500/15 text-orange-800 border-orange-500/30',

  DELAYED: 'bg-rose-500/15 text-rose-700 border-rose-500/30',
  FLAGGED: 'bg-rose-500/15 text-rose-700 border-rose-500/30',
  REJECTED: 'bg-rose-500/15 text-rose-700 border-rose-500/30',
  OVERDUE: 'bg-rose-500/15 text-rose-700 border-rose-500/30',
  BLOCKED: 'bg-rose-500/15 text-rose-700 border-rose-500/30',
  FAILED: 'bg-rose-500/15 text-rose-700 border-rose-500/30',
  ERROR: 'bg-rose-500/15 text-rose-700 border-rose-500/30',
  CRITICAL: 'bg-rose-500/25 text-rose-800 border-rose-500/40',
  MISMATCH: 'bg-rose-500/15 text-rose-700 border-rose-500/30',
};

export function StatusBadge({ value, className = '' }) {
  const ctx = useGlassTheme();
  const isCrystal = ctx?.glassTheme === 'crystal';
  const map = isCrystal ? LIGHT_VARIANTS : DARK_VARIANTS;
  const fallback = isCrystal
    ? 'bg-slate-500/10 text-slate-700 border-slate-400/30'
    : 'bg-white/10 text-slate-200 border-white/15';

  const style = map[value] || fallback;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border backdrop-blur-md whitespace-nowrap ${style} ${className}`}
    >
      {String(value || 'N/A').replace(/_/g, ' ')}
    </span>
  );
}
