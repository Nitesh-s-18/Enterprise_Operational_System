import { X } from 'lucide-react';
import { useGlassTheme } from '../context/ThemeContext.jsx';

export function Modal({ open, onClose, title, children, maxWidth = 'max-w-lg' }) {
  const ctx = useGlassTheme();
  const isCrystal = ctx?.glassTheme === 'crystal';

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div
        className={`rounded-2xl border shadow-2xl w-full ${maxWidth} max-h-[90vh] flex flex-col backdrop-blur-2xl ${
          isCrystal
            ? 'bg-white/85 border-white/80 text-slate-900'
            : 'bg-[#16122e]/90 border-white/15 text-slate-100'
        }`}
      >
        <div
          className={`flex items-center justify-between px-5 py-4 border-b ${
            isCrystal ? 'border-slate-200/70' : 'border-white/10'
          }`}
        >
          <h3 className="text-base font-semibold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className={`p-1 rounded-lg transition-colors ${
              isCrystal
                ? 'text-slate-500 hover:text-slate-800 hover:bg-slate-200/50'
                : 'text-slate-400 hover:text-white hover:bg-white/10'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto glass-main">{children}</div>
      </div>
    </div>
  );
}
