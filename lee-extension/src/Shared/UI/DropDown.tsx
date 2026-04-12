import React, { useState, useRef, useEffect } from "react"
import { Icons } from "./Icons"

export interface DropDownOption {
  value: string
  label: string
}

interface DropDownProps {
  options: DropDownOption[]
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  disabled?: boolean
}

/**
 * A reusable, premium dropdown component that matches the Lee Assistant brand design.
 * Features:
 * - Rounded-xl corner system
 * - Soft shadows and borders
 * - Smooth transition animations
 * - Accessible focus states
 */
export const DropDown: React.FC<DropDownProps> = ({
  options,
  value,
  onChange,
  placeholder = "Select...",
  className = "",
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside)
    }
    
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [isOpen])

  const selectedOption = options.find((opt) => opt.value === value)

  return (
    <div ref={containerRef} className={`relative min-w-[140px] select-none ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full flex items-center justify-between px-6 py-3 bg-brand-gray-light border border-gray-100 rounded-full text-xs font-medium text-slate-900 transition-all duration-300 hover:bg-white focus:bg-white focus:ring-4 focus:ring-brand-indigo/10 focus:border-brand-indigo/20 outline-none ${
          disabled ? "opacity-70 cursor-not-allowed" : "cursor-pointer active:scale-[0.98]"
        } ${isOpen ? "bg-white ring-4 ring-brand-indigo/10 border-brand-indigo/20" : ""}`}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        <Icons.ChevronDown
          className={`w-3.5 h-3.5 ml-auto transition-transform duration-300 ease-out ${isOpen ? "rotate-180 text-brand-indigo" : "text-brand-gray/40"}`}
        />
      </button>

      {isOpen && (
        <div className="absolute top-[calc(100%+8px)] left-0 right-0 z-[100] bg-white border border-gray-100 shadow-2xl rounded-2xl py-2 animate-in fade-in zoom-in-95 slide-in-from-top-2 duration-200 origin-top">
          <div className="max-h-60 overflow-y-auto overflow-x-hidden px-1 space-y-0.5">
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value)
                  setIsOpen(false)
                }}
                className={`w-full text-left px-3 py-2.5 rounded-xl text-[11px] font-bold transition-all duration-200 ${
                  option.value === value 
                    ? "text-brand-indigo bg-brand-indigo/5" 
                    : "text-slate-600 hover:bg-gray-50 hover:text-slate-900"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
