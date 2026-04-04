import React, { type ReactNode } from "react"

export type TagVariant =
  | "primary"
  | "secondary"
  | "primary-outlined"
  | "secondary-outlined"
  | "success"
  | "danger"
  | "warning"
  | "gray"

interface TagProps {
  variant?: TagVariant
  size?: "sm" | "md"
  icon?: ReactNode
  children: ReactNode
  className?: string
}

export const Tag: React.FC<TagProps> = ({
  variant = "primary",
  size = "sm",
  icon,
  children,
  className = ""
}) => {
  const variantClasses: Record<TagVariant, string> = {
    primary: "bg-brand-indigo text-white shadow-sm",
    secondary: "bg-brand-gray-light text-brand-gray border border-gray-100/50",
    "primary-outlined": "border border-brand-indigo text-brand-indigo bg-transparent",
    "secondary-outlined": "border border-gray-200 text-brand-gray bg-transparent",
    success: "bg-brand-emerald/10 text-brand-emerald border border-brand-emerald/20",
    danger: "bg-brand-rose/10 text-brand-rose border border-brand-rose/20",
    warning: "bg-amber-500/10 text-amber-600 border border-amber-500/20",
    gray: "bg-gray-100 text-gray-600 border border-gray-200"
  }

  const sizeClasses = {
    sm: "px-2 py-0.5 text-[9px]",
    md: "px-3 py-1 text-[11px] font-extrabold"
  }

  const baseClasses = `inline-flex items-center gap-1 rounded-full uppercase tracking-wider transition-all duration-200 font-bold ${sizeClasses[size]}`

  return (
    <span className={`${baseClasses} ${variantClasses[variant]} ${className}`}>
      {icon && <span className="flex-shrink-0">{icon}</span>}
      <span className="truncate">{children}</span>
    </span>
  )
}
