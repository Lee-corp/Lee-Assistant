import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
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

  const toast = useCallback((config: Omit<ToastConfig, 'id'>) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { type: 'success', duration: 4000, ...config, id }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toast, dismissToast }}>
      {children}
      {/* Toast Container */}
      <div
        className="toast-container"
        style={{
          position: 'fixed',
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
          pointerEvents: 'none',
          width: '100%',
          maxWidth: '400px',
          padding: '1.5rem',
          // Desktop default (Bottom-Right)
          bottom: 0,
          right: 0,
        }}
      >
        <style>{`
          @media (max-width: 640px) {
            .toast-container {
              top: 0 !important;
              bottom: auto !important;
              right: 0 !important;
              left: 0 !important;
              margin: 0 auto !important;
              display: flex !important;
              flex-direction: column !important;
            }
          }
          @keyframes toastIn {
            from { transform: translateY(1rem); opacity: 0; }
            to { transform: translateY(0); opacity: 1; }
          }
          @keyframes toastInMobile {
            from { transform: translateY(-1rem); opacity: 0; }
            to { transform: translateY(0); opacity: 1; }
          }
        `}</style>
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} dismiss={() => dismissToast(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
};

const TOAST_ICON_COLORS: Record<ToastType, string> = {
  error:   '#ef4444',
  warning: '#f59e0b',
  info:    '#3b82f6',
  success: '#10b981',
};

const ToastItem = ({ toast, dismiss }: { toast: ToastConfig; dismiss: () => void }) => {
  useEffect(() => {
    if (toast.duration !== 0) {
      const timer = setTimeout(dismiss, toast.duration || 4000);
      return () => clearTimeout(timer);
    }
  }, [toast, dismiss]);

  const type = toast.type || 'success';
  const iconColor = TOAST_ICON_COLORS[type];

  return (
    <div
      className="toast-item"
      style={{
        pointerEvents: 'auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
        padding: '1rem',
        borderRadius: '1.25rem',
        border: '1px solid rgba(255, 255, 255, 0.4)',
        background: 'rgba(255, 255, 255, 0.85)',
        backdropFilter: 'blur(16px) saturate(180%)',
        boxShadow: '0 10px 40px -10px rgba(0,0,0,0.12), 0 0 0 1px rgba(0,0,0,0.02)',
        width: '100%',
        animation: 'toastIn 0.4s cubic-bezier(0.2, 0.8, 0.2, 1)',
        fontFamily: "'Outfit', sans-serif",
      }}
    >
      <style>{`
        @media (max-width: 640px) {
          .toast-item {
            animation: toastInMobile 0.4s cubic-bezier(0.2, 0.8, 0.2, 1) !important;
          }
        }
      `}</style>
      <div style={{ display: 'flex', gap: '0.875rem', alignItems: 'center', minWidth: 0 }}>
        <div
          style={{
            flexShrink: 0,
            width: '2.25rem',
            height: '2.25rem',
            borderRadius: '0.75rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: `${iconColor}15`,
            color: iconColor,
          }}
        >
          <svg style={{ width: '1.25rem', height: '1.25rem' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            {type === 'error' ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
            ) : type === 'warning' ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 18.5c-.77.833.192 2.5 1.732 2.5z" />
            ) : type === 'info' ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            )}
          </svg>
        </div>
        <p style={{
          fontSize: '0.875rem',
          fontWeight: 600,
          color: '#0f172a',
          lineHeight: 1.5,
          margin: 0,
        }}>
          {toast.message}
        </p>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
        {toast.secondaryAction && (
          <button
            onClick={() => { toast.secondaryAction!.onClick(); dismiss(); }}
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              color: '#64748b',
              background: 'transparent',
              border: 'none',
              padding: '0.5rem 0.75rem',
              borderRadius: '0.75rem',
              cursor: 'pointer',
            }}
          >
            {toast.secondaryAction.label}
          </button>
        )}
        {toast.action && (
          <button
            onClick={() => { toast.action!.onClick(); dismiss(); }}
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              color: '#4f46e5',
              background: '#4f46e510',
              border: 'none',
              padding: '0.5rem 0.875rem',
              borderRadius: '0.75rem',
              cursor: 'pointer',
            }}
          >
            {toast.action.label}
          </button>
        )}
        <button
          onClick={dismiss}
          style={{
            color: '#94a3b8',
            background: 'transparent',
            border: 'none',
            borderRadius: '50%',
            padding: '0.5rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'color 0.2s',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.color = '#475569')}
          onMouseLeave={(e) => (e.currentTarget.style.color = '#94a3b8')}
        >
          <svg style={{ width: '1.125rem', height: '1.125rem' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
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
