import React, { forwardRef } from 'react';
import { Icons } from './Icons';

export type CheckboxSize = 'sm' | 'md';

interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: React.ReactNode;
  error?: string;
  size?: CheckboxSize;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  ({ label, error, size = 'md', className = '', ...props }, ref) => {
    const sizeClasses = {
      sm: 'w-4 h-4 rounded-md',
      md: 'w-5 h-5 rounded-lg',
    };

    const iconSizeClasses = {
      sm: 'w-2.5 h-2.5',
      md: 'w-3.5 h-3.5',
    };

    return (
      <div className={`flex flex-col space-y-1.5 ${className}`}>
        <label className="group flex items-start space-x-3 cursor-pointer select-none">
          <div className="relative flex items-center pt-0.5">
            <input
              type="checkbox"
              className="peer sr-only"
              ref={ref}
              {...props}
            />
            {/* Visual Checkbox Container */}
            <div className={`
              ${sizeClasses[size]}
              flex items-center justify-center
              bg-white border-2 border-gray-200 
              transition-all duration-200 ease-in-out
              peer-checked:bg-brand-indigo peer-checked:border-brand-indigo
              peer-hover:border-brand-indigo/50
              peer-focus:ring-2 peer-focus:ring-brand-indigo/20 peer-focus:ring-offset-0
              peer-disabled:opacity-50 peer-disabled:bg-gray-100 peer-disabled:cursor-not-allowed
            `}>
              <Icons.Check 
                className={`
                  ${iconSizeClasses[size]} 
                  text-white 
                  transform scale-0 peer-checked:scale-100 
                  transition-transform duration-200 ease-in-out
                `} 
              />
            </div>
          </div>
          {label && (
            <span className={`
              ${size === 'sm' ? 'text-[11px]' : 'text-xs'} 
              text-slate-600 font-medium leading-tight pt-0.5
              group-hover:text-slate-900 transition-colors duration-200
            `}>
              {label}
            </span>
          )}
        </label>
        {error && (
          <p className="text-[10px] text-brand-rose font-bold uppercase tracking-wider pl-8 animate-in fade-in slide-in-from-left-1">
            {error}
          </p>
        )}
      </div>
    );
  }
);

Checkbox.displayName = 'Checkbox';
