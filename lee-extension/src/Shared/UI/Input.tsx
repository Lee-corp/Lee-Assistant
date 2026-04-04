import React, { forwardRef, type InputHTMLAttributes, type ReactNode } from "react"

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  leftIcon?: ReactNode
  rightElement?: ReactNode
  containerClassName?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, leftIcon, rightElement, className = "", containerClassName = "", ...props }, ref) => {
    return (
      <div className={`w-full flex flex-col space-y-1.5 ${containerClassName}`}>
        {label && (
          <label className="text-micro font-bold uppercase tracking-wider text-brand-gray ml-4">
            {label}
          </label>
        )}

        <div className="relative flex items-center group">
          {leftIcon && (
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-brand-gray group-focus-within:text-brand-indigo transition-colors duration-300">
              {leftIcon}
            </div>
          )}

          <input
            ref={ref}
            className={`
              w-full 
              ${leftIcon ? "pl-11" : "px-6"} 
              ${rightElement ? "pr-11" : "pr-6"} 
              py-3 
              bg-brand-gray-light 
              rounded-full 
              border border-gray-100 
              focus:bg-white 
              focus:ring-4 focus:ring-brand-indigo/10 
              focus:outline-none 
              transition-all duration-300 
              placeholder-brand-gray/60 
              text-slate-900 
              text-xs font-medium
              disabled:opacity-70 disabled:cursor-not-allowed
              ${error ? "border-brand-rose/50 bg-brand-rose/5" : ""}
              ${className}
            `}
            {...props}
          />

          {rightElement && (
            <div className="absolute inset-y-0 right-0 pr-4 flex items-center">
              {rightElement}
            </div>
          )}
        </div>

        {error && (
          <p className="text-[10px] font-bold uppercase tracking-wide text-brand-rose ml-4 animate-in fade-in slide-in-from-top-1">
            {error}
          </p>
        )}
      </div>
    )
  }
)

Input.displayName = "Input"
