import React, { type ReactNode } from "react"

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outlined-secondary"
  | "salesforce"
  | "danger"
  | "danger-outline"
  | "success"
  | "success-outline"
  | "transparent"
  | "salesforce-outlined"
  | "ai-assistant"
  | "outlined"

export type ButtonSize = "xs" | "sm" | "md" | "lg" | "xl"

export type ButtonSize = "xs" | "sm" | "md" | "lg" | "xl"

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  expandOnHover?: boolean
  expandDirection?: "left" | "right"
  responsiveLabel?: boolean
  icon?: ReactNode
  hoverIcon?: ReactNode
  label?: string
  loading?: boolean
  isActive?: boolean
}

export const Button: React.FC<ButtonProps> = ({
  variant = "primary",
  size = "md",
  expandOnHover = false,
  expandDirection = "right",
  responsiveLabel = false,
  icon,
  hoverIcon,
  label,
  loading = false,
  className = "",
  disabled,
  children,
  isActive = false,
  ...props
}) => {
  const variantClasses: Record<ButtonVariant, string> = {
    primary: "bg-brand-indigo text-white hover:bg-indigo-700 focus:ring-brand-indigo/20",
    secondary: "bg-brand-gray-light text-brand-gray hover:bg-gray-100 focus:ring-gray-100",
    "outlined-secondary": "bg-white border border-gray-200 text-brand-gray hover:bg-brand-gray-light hover:text-gray-600 focus:ring-gray-100",
    salesforce: expandOnHover
      ? "bg-brand-gray-light text-brand-gray hover:bg-blue-600 hover:text-white sm:bg-blue-600 sm:text-white focus:ring-blue-100"
      : "bg-blue-600 text-white hover:bg-blue-700 focus:ring-blue-100",
    danger: "bg-brand-rose text-white hover:bg-rose-600 focus:ring-rose-200",
    "danger-outline": "bg-transparent border border-brand-rose text-brand-rose hover:bg-brand-rose hover:text-white focus:ring-rose-200",
    success: "bg-brand-emerald text-white hover:bg-emerald-600 focus:ring-emerald-200",
    "success-outline": "bg-transparent border border-brand-emerald text-brand-emerald hover:bg-brand-emerald hover:text-white focus:ring-emerald-200",
    transparent: "bg-transparent text-brand-gray hover:bg-brand-gray-light hover:text-gray-600 focus:ring-gray-100",
    "salesforce-outlined": "bg-transparent border border-brand-gray-light text-brand-gray hover:bg-brand-gray-light hover:text-gray-600 focus:ring-gray-100",
    "ai-assistant": "bg-brand-indigo text-white hover:bg-indigo-700 focus:ring-brand-indigo/20",
    "outlined": "bg-transparent border border-brand-gray-light text-brand-gray hover:bg-brand-gray-light hover:text-gray-600 focus:ring-gray-100"
  }

  const sizeClasses: Record<ButtonSize, { base: string; icon: string; text: string; padding: string; width: string }> = {
    xs: { base: "h-7", icon: "w-7 h-7", text: "text-[10px]", padding: "px-2", width: "w-7" },
    sm: { base: "h-8", icon: "w-8 h-8", text: "text-[11px]", padding: "px-2.5", width: "w-8" },
    md: { base: "h-9", icon: "w-9 h-9", text: "text-xs", padding: "px-4", width: "w-9" },
    lg: { base: "h-11", icon: "w-11 h-11", text: "text-xs", padding: "px-6", width: "w-11" },
    xl: { base: "h-14", icon: "w-14 h-14", text: "text-xs", padding: "px-8", width: "w-14" }
  }

  const currentSize = sizeClasses[size]
  const isLeft = expandDirection === "left"
  const baseClasses = `group flex flex-row items-center ${isLeft ? "justify-end" : "justify-start"} ${currentSize.base} ${currentSize.text} rounded-full font-semibold transition-all duration-200 linear overflow-hidden shadow-sm outline-none focus:ring-2 flex-shrink-0`

  const activeClasses = isActive
    ? `${variant === "danger" || variant === "danger-outline" ? "bg-brand-rose text-white ring-2 ring-brand-rose/20" : "bg-brand-indigo text-white ring-2 ring-brand-indigo/20"}`
    : ""

  const isCollapsedInitially = expandOnHover || responsiveLabel
  const hasLabel = Boolean(label || children)

  const expansionClasses = isCollapsedInitially
    ? `w-max min-w-[2.25rem] max-w-[2.25rem] transition-all duration-200 ease-out ${expandOnHover ? "hover:max-w-[400px]" : ""} ${responsiveLabel ? "sm:max-w-[400px]" : ""}`
    : hasLabel ? currentSize.padding : currentSize.width

  return (
    <button
      disabled={disabled || loading}
      className={`${baseClasses} ${variantClasses[variant]} ${activeClasses} ${expansionClasses} ${disabled || loading ? "opacity-70 cursor-not-allowed" : ""} ${className}`}
      {...props}
    >

      {(icon || hoverIcon || loading) && (
        <div className={`flex-shrink-0 ${currentSize.icon} flex items-center justify-center transition-transform duration-200 linear ${isLeft ? "order-2" : "order-1"}`}>
          {hoverIcon && (
            <div className={`hidden ${expandOnHover ? "group-hover:flex" : ""} ${responsiveLabel ? "sm:flex" : ""} items-center justify-center animate-in zoom-in duration-200`}>
              {hoverIcon}
            </div>
          )}
          <div className={`${hoverIcon ? (expandOnHover ? "group-hover:hidden" : "") : ""} ${hoverIcon ? (responsiveLabel ? "sm:hidden" : "") : ""} flex items-center justify-center`}>
            {loading ? (
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
            ) : (
              icon
            )}
          </div>
        </div>
      )}

      {(label || children) && (
        <span className={`whitespace-nowrap transition-all duration-300 ease-in-out overflow-hidden min-w-0 flex-1 flex justify-center ${isLeft ? "order-1 pl-4" : "order-2 pr-4"} ${expandOnHover ? "max-w-0 group-hover:max-w-[300px] opacity-0 group-hover:opacity-100" : "max-w-[400px] opacity-100"} ${responsiveLabel ? "max-w-0 sm:max-w-[400px] opacity-0 sm:opacity-100" : ""} ${!(icon || hoverIcon || loading) ? "!p-0 !pr-0 !pl-0" : ""}`}>
          <span className={`inline-flex items-center whitespace-nowrap ${!(icon || hoverIcon || loading) ? "" : (isLeft ? "pr-2" : "pl-2")}`}>
            {label}
            {children}
          </span>
        </span>
      )}
    </button>
  )
}
