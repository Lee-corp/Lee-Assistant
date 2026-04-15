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
        style={{
          position: 'fixed',
          bottom: '6rem',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.5rem',
          pointerEvents: 'none',
          width: '100%',
          maxWidth: '320px',
          padding: '0 1rem',
        }}
      >
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} dismiss={() => dismissToast(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
};

const TOAST_STYLES: Record<ToastType, { bg: string; border: string; icon: string; iconBg: string }> = {
  error:   { bg: 'rgba(254, 242, 242, 0.95)', border: 'rgba(254, 202, 202, 0.6)', icon: '#dc2626', iconBg: 'rgba(254, 226, 226, 0.8)' },
  warning: { bg: 'rgba(255, 251, 235, 0.95)', border: 'rgba(253, 230, 138, 0.6)', icon: '#d97706', iconBg: 'rgba(254, 243, 199, 0.8)' },
  info:    { bg: 'rgba(239, 246, 255, 0.95)', border: 'rgba(191, 219, 254, 0.6)', icon: '#2563eb', iconBg: 'rgba(219, 234, 254, 0.8)' },
  success: { bg: 'rgba(240, 253, 244, 0.95)', border: 'rgba(187, 247, 208, 0.6)', icon: '#16a34a', iconBg: 'rgba(220, 252, 231, 0.8)' },
};

const ToastItem = ({ toast, dismiss }: { toast: ToastConfig; dismiss: () => void }) => {
  useEffect(() => {
    if (toast.duration !== 0) {
      const timer = setTimeout(dismiss, toast.duration || 4000);
      return () => clearTimeout(timer);
    }
  }, [toast, dismiss]);

  const type = toast.type || 'success';
  const style = TOAST_STYLES[type];

  return (
    <div
      style={{
        pointerEvents: 'auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        padding: '0.75rem',
        borderRadius: '1rem',
        border: `1px solid ${style.border}`,
        background: style.bg,
        backdropFilter: 'blur(12px)',
        boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
        width: '100%',
        transition: 'all 0.3s ease',
        animation: 'slideUp 0.3s ease-out',
        fontFamily: "'Outfit', sans-serif",
      }}
    >
      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', minWidth: 0, paddingRight: '0.5rem' }}>
        <div
          style={{
            flexShrink: 0,
            width: '2rem',
            height: '2rem',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: style.iconBg,
            color: style.icon,
          }}
        >
          <svg style={{ width: '1rem', height: '1rem' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            {type === 'error' ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            ) : type === 'warning' ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 18.5c-.77.833.192 2.5 1.732 2.5z" />
            ) : type === 'info' ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            )}
          </svg>
        </div>
        <p style={{
          fontSize: '0.8125rem',
          fontWeight: 600,
          color: '#1f2937',
          lineHeight: 1.4,
          wordBreak: 'break-word',
          margin: 0,
        }}>
          {toast.message}
        </p>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
        {toast.secondaryAction && (
          <button
            onClick={() => { toast.secondaryAction!.onClick(); dismiss(); }}
            style={{
              fontSize: '0.625rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: '#6b7280',
              background: 'transparent',
              border: 'none',
              padding: '0.375rem 0.5rem',
              borderRadius: '0.375rem',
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
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: '#4f46e5',
              background: 'transparent',
              border: 'none',
              padding: '0.25rem 0.5rem',
              borderRadius: '0.375rem',
              cursor: 'pointer',
            }}
          >
            {toast.action.label}
          </button>
        )}
        <button
          onClick={dismiss}
          style={{
            color: '#9ca3af',
            background: 'transparent',
            border: 'none',
            borderRadius: '50%',
            padding: '0.25rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <svg style={{ width: '1rem', height: '1rem' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
