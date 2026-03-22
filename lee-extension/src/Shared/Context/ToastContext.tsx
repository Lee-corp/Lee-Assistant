import React, { createContext, useContext, useState, useEffect } from 'react';
import type { ReactNode } from 'react';

export type ToastType = 'success' | 'info' | 'error' | 'warning';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastConfig {
  id: string;
  message: string;
  type?: ToastType;
  duration?: number;
  action?: ToastAction;
  secondaryAction?: ToastAction;
}

interface ToastContextValue {
  toast: (config: Omit<ToastConfig, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export const ToastProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastConfig[]>([]);

  const toast = (config: Omit<ToastConfig, 'id'>) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { type: 'success', duration: 4000, ...config, id }]);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <ToastContext.Provider value={{ toast, dismissToast }}>
      {children}
      {/* Toast Container */}
      <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[9999] flex flex-col items-center gap-2 pointer-events-none w-full max-w-[320px] px-4">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} dismiss={() => dismissToast(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
};

const ToastItem = ({ toast, dismiss }: { toast: ToastConfig; dismiss: () => void }) => {
  useEffect(() => {
    if (toast.duration !== 0) {
      const timer = setTimeout(() => {
        dismiss();
      }, toast.duration || 4000);
      return () => clearTimeout(timer);
    }
  }, [toast, dismiss]);

  return (
    <div
      className={`pointer-events-auto flex items-center justify-between gap-3 px-3 py-3 rounded-2xl shadow-xl border w-full transform transition-all translate-y-0 opacity-100 ${
        toast.type === 'error'
          ? 'bg-red-50 border-red-200 shadow-red-100/50'
          : toast.type === 'warning'
          ? 'bg-amber-50 border-amber-200 shadow-amber-100/50'
          : toast.type === 'info'
          ? 'bg-blue-50 border-blue-200 shadow-blue-100/50'
          : 'bg-white border-green-100 shadow-green-100/50'
      }`}
    >
      <div className="flex gap-3 items-center min-w-0 pr-2">
        <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
          toast.type === 'error' ? 'bg-red-100 text-red-600' :
          toast.type === 'warning' ? 'bg-amber-100 text-amber-600' :
          toast.type === 'info' ? 'bg-blue-100 text-blue-600' :
          'bg-green-100 text-green-600'
        }`}>
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            {toast.type === 'error' ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            ) : toast.type === 'warning' ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 18.5c-.77.833.192 2.5 1.732 2.5z" />
            ) : toast.type === 'info' ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            )}
          </svg>
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-snug break-words max-h-32 overflow-y-auto custom-scrollbar">{toast.message}</p>
      </div>

      <div className="flex items-center gap-1 flex-shrink-0 mt-0">
        {toast.secondaryAction && (
          <button
            onClick={() => {
              toast.secondaryAction!.onClick();
              dismiss();
            }}
            className="text-[10px] font-bold uppercase tracking-wide text-gray-500 hover:text-gray-700 hover:bg-gray-100 px-2 py-1.5 rounded transition-colors focus:outline-none"
          >
            {toast.secondaryAction.label}
          </button>
        )}
        {toast.action && (
          <button
            onClick={() => {
              toast.action!.onClick();
              dismiss();
            }}
            className="text-xs font-semibold uppercase tracking-wide text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 px-2 py-1 rounded transition-colors focus:outline-none"
          >
            {toast.action.label}
          </button>
        )}
        <button
          onClick={dismiss}
          className="text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full p-1 transition-colors focus:outline-none"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within ToastProvider');
  return context;
};
