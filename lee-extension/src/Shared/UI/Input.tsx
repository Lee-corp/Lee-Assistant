import React, { forwardRef, type InputHTMLAttributes, type ReactNode } from "react"

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement | HTMLTextAreaElement> {
  label?: string
  error?: string
  leftIcon?: ReactNode
  rightElement?: ReactNode
  containerClassName?: string
  long?: boolean
  rows?: number
}

export const Input = forwardRef<HTMLInputElement | HTMLTextAreaElement, InputProps>(
  ({ label, error, leftIcon, rightElement, className = "", containerClassName = "", long = false, ...props }, ref) => {
    const Component = long ? "textarea" : "input"
    
    return (
      <div className={`w-full flex flex-col space-y-1.5 ${containerClassName}`}>
        {label && (
          <label className="text-micro font-bold uppercase tracking-wider text-brand-gray ml-4">
            {label}
          </label>
        )}

        <div className="relative flex items-center group">
          {leftIcon && (
            <div className={`absolute left-0 pl-4 flex items-center pointer-events-none text-brand-gray group-focus-within:text-brand-indigo transition-colors duration-300 ${long ? "top-4" : "inset-y-0"}`}>
              {leftIcon}
            </div>
          )}

          <Component
            ref={ref as any}
            className={`
              w-full 
              ${leftIcon ? "pl-11" : "px-6"} 
              ${rightElement ? "pr-11" : "pr-6"} 
              ${long ? "py-4 rounded-3xl min-h-[100px] resize-none" : "py-3 rounded-full"} 
              bg-brand-gray-light 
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
            {...(props as any)}
          />

          {rightElement && (
            <div className={`absolute right-0 pr-4 flex items-center ${long ? "top-4" : "inset-y-0"}`}>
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
