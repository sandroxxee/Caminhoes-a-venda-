import React, { memo } from 'react';
import { useToasts } from '../context/AppContext';
import { CheckCircle2, AlertCircle, Info, XCircle, X } from 'lucide-react';

export const ToastContainer: React.FC = memo(() => {
  const { toasts, removeToast } = useToasts();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-3 max-w-sm w-full pointer-events-none">
      {toasts.map(toast => {
        let Icon = CheckCircle2;
        let bg = 'bg-emerald-600 text-white';
        if (toast.type === 'error') {
          Icon = XCircle;
          bg = 'bg-red-600 text-white';
        } else if (toast.type === 'warning') {
          Icon = AlertCircle;
          bg = 'bg-amber-600 text-white';
        } else if (toast.type === 'info') {
          Icon = Info;
          bg = 'bg-[#1877f2] text-white';
        }

        return (
          <div
            key={toast.id}
            className={`${bg} px-4 py-3 rounded-2xl shadow-xl pointer-events-auto flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-4 duration-300`}
          >
            <div className="flex items-center gap-2.5">
              <Icon className="w-5 h-5 shrink-0" />
              <p className="text-xs font-semibold leading-snug">{toast.message}</p>
            </div>
            <button
              onClick={() => removeToast(toast.id)}
              className="text-white/80 hover:text-white p-1 rounded-lg transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
});

ToastContainer.displayName = 'ToastContainer';
