import React, { type ReactNode } from 'react';
import { Icons } from './Icons';

export type DropButtonStatus = 'approved' | 'rejected' | 'pending';

interface DropButtonProps {
  label: string;
  icon?: ReactNode;
  isOpen: boolean;
  onClick: () => void;
  status?: DropButtonStatus;
  className?: string;
}

export const DropButton = ({
  label,
  icon,
  isOpen,
  onClick,
  status = 'pending',
  className = '',
}: DropButtonProps) => {
  const statusConfig = {
    approved: {
      border: 'border-brand-emerald',
      bg: 'bg-brand-emerald/5',
      indicator: <Icons.Check className="w-3.5 h-3.5 text-brand-emerald" />,
      text: 'text-brand-emerald',
    },
    rejected: {
      border: 'border-brand-rose',
      bg: 'bg-brand-rose/5',
      indicator: <Icons.Close className="w-3.5 h-3.5 text-brand-rose" />,
      text: 'text-brand-rose',
    },
    pending: {
      border: 'border-gray-200',
      bg: 'bg-white/50 backdrop-blur-sm',
      indicator: null,
      text: 'text-slate-800',
    },
  };

  const currentStatus = statusConfig[status];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-all duration-300 group ${currentStatus.border} ${currentStatus.bg} ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center justify-center h-5 w-5 flex-shrink-0">
          {currentStatus.indicator || (icon ? (
             <div className="text-brand-gray group-hover:text-brand-indigo transition-colors">{icon}</div>
          ) : (
            <div className="h-1.5 w-1.5 rounded-full bg-brand-indigo/30 group-hover:bg-brand-indigo transition-colors" />
          ))}
        </div>
        <span className={`text-sm font-bold truncate font-sans tracking-tight ${currentStatus.text}`}>
          {label}
        </span>
      </div>
      <div className={`transition-all duration-300 ${isOpen ? 'rotate-180 text-brand-indigo' : 'text-slate-400 group-hover:text-slate-600'}`}>
        <Icons.ChevronDown className="w-4 h-4" />
      </div>
    </button>
  );
};
