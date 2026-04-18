import React from 'react';
import { Icons } from './Icons';

export type PopupAlertType = 'info' | 'danger' | 'warning' | 'success' | 'hint';
export type PopupAlertSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface PopupAlertProps {
  type?: PopupAlertType;
  size?: PopupAlertSize;
  children: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
  important?: boolean;
}

export const PopupAlert = ({
  type = 'info',
  size = 'md',
  children,
  icon,
  className = '',
  important = false,
}: PopupAlertProps) => {
  const typeClasses: Record<PopupAlertType, string> = {
    info: 'bg-brand-indigo/5 border-brand-indigo/10 text-slate-600',
    danger: 'bg-brand-rose/5 border-brand-rose/10 text-slate-600',
    warning: 'bg-amber-500/5 border-amber-500/10 text-slate-600',
    success: 'bg-brand-emerald/5 border-brand-emerald/10 text-slate-600',
    hint: 'bg-slate-500/5 border-slate-500/10 text-slate-600',
  };

  const accentColorClasses: Record<PopupAlertType, string> = {
    info: 'text-brand-indigo',
    danger: 'text-brand-rose',
    warning: 'text-amber-600',
    success: 'text-brand-emerald',
    hint: 'text-slate-500',
  };

  const sizeClasses: Record<PopupAlertSize, { container: string; text: string; icon: string; spacing: string }> = {
    xs: { container: 'px-2 py-1.5 rounded-lg', text: 'text-[9px]', icon: 'w-3 h-3', spacing: 'space-x-1.5' },
    sm: { container: 'px-3 py-2 rounded-xl', text: 'text-[10px]', icon: 'w-3.5 h-3.5', spacing: 'space-x-2' },
    md: { container: 'px-4 py-3 rounded-2xl', text: 'text-[11px]', icon: 'w-4 h-4', spacing: 'space-x-3' },
    lg: { container: 'px-5 py-4 rounded-[1.25rem]', text: 'text-xs', icon: 'w-5 h-5', spacing: 'space-x-4' },
    xl: { container: 'px-6 py-5 rounded-[1.5rem]', text: 'text-sm', icon: 'w-6 h-6', spacing: 'space-x-5' },
  };

  const currentSize = sizeClasses[size];

  const defaultIcons: Record<PopupAlertType, React.ReactNode> = {
    info: <Icons.AlertCircle className={`${currentSize.icon} ${accentColorClasses.info}`} />,
    danger: <Icons.AlertCircle className={`${currentSize.icon} ${accentColorClasses.danger}`} />,
    warning: <Icons.AlertCircle className={`${currentSize.icon} ${accentColorClasses.warning}`} />,
    success: <Icons.Check className={`${currentSize.icon} ${accentColorClasses.success}`} />,
    hint: <Icons.Filters className={`${currentSize.icon} ${accentColorClasses.hint}`} />,
  };

  return (
    <div 
      className={`
        flex items-start border ${currentSize.container} ${currentSize.spacing} 
        ${typeClasses[type]} ${className}
      `}
    >
      <div className="flex-none pt-0.5">
        {icon || defaultIcons[type]}
      </div>
      <div className={`${currentSize.text} font-semibold leading-relaxed tracking-tight`}>
        {important && (
          <span className={`${accentColorClasses[type]} font-bold mr-1 uppercase`}>
            Important:
          </span>
        )}
        {children}
      </div>
    </div>
  );
};
