import React, { type ReactNode } from "react"

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outlined-secondary"
  | "salesforce"
  | "danger"
  | "success"
  | "transparent"

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  expandOnHover?: boolean
  expandDirection?: "left" | "right"
  responsiveLabel?: boolean
  icon?: ReactNode
  hoverIcon?: ReactNode
  label?: string
  loading?: boolean
}

/**
 * A reusable, brand-compliant button component that handles:
 * - Variants (Primary, Secondary, Outlined, Salesforce, etc.)
 * - Expansion interactions (Expand on Hover)
 * - Responsive behaviors (Show label on larger screens)
 */
export const Button: React.FC<ButtonProps> = ({
  variant = "primary",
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
  ...props
}) => {
  // Variant Styles based on DESIGN.md
  // Special handling for Salesforce: Gray at rest, Blue on hover/expand
  const variantClasses: Record<ButtonVariant, string> = {
    primary: "bg-brand-indigo text-white hover:bg-indigo-700 focus:ring-brand-indigo/20",
    secondary: "bg-brand-gray-light text-brand-gray hover:bg-gray-100 focus:ring-gray-100",
    "outlined-secondary": "bg-white border border-gray-200 text-brand-gray hover:bg-brand-gray-light hover:text-gray-600 focus:ring-gray-100",
    salesforce: expandOnHover 
      ? "bg-brand-gray-light text-brand-gray hover:bg-blue-600 hover:text-white sm:bg-blue-600 sm:text-white focus:ring-blue-100" 
      : "bg-blue-600 text-white hover:bg-blue-700 focus:ring-blue-100",
    danger: "bg-brand-rose text-white hover:bg-rose-600 focus:ring-rose-200",
    success: "bg-brand-emerald text-white hover:bg-emerald-600 focus:ring-emerald-200",
    transparent: "bg-transparent text-brand-gray hover:bg-brand-gray-light hover:text-gray-600 focus:ring-gray-100"
  }

  // Base persistent classes
  const isLeft = expandDirection === "left"
  const baseClasses = `group flex flex-row items-center ${isLeft ? "justify-end" : "justify-start"} h-9 rounded-full font-bold transition-all duration-200 linear overflow-hidden shadow-sm outline-none focus:ring-2 flex-shrink-0`

  // Dynamic Expansion Logic
  // - If it's a responsive label, it starts as max-w-9 on mobile.
  // - If it's an expand-on-hover button, it also starts as max-w-9.
  const isCollapsedInitially = expandOnHover || responsiveLabel

  const expansionClasses = isCollapsedInitially
    ? `w-max min-w-[2.25rem] max-w-9 transition-all duration-200 ease-out ${expandOnHover ? "hover:max-w-[400px]" : ""} ${responsiveLabel ? "sm:max-w-[400px]" : ""}`
    : "px-3.5"

  return (
    <button
      disabled={disabled || loading}
      className={`${baseClasses} ${variantClasses[variant]} ${expansionClasses} ${disabled || loading ? "opacity-70 cursor-not-allowed" : ""} ${className}`}
      {...props}
    >
      {/* Icon Area: Fixed width matching the circular button size. 
          Use order-2 for left expansion to anchor the icon on the right. */}
      <div className={`flex-shrink-0 w-9 h-9 flex items-center justify-center transition-transform duration-200 linear ${isLeft ? "order-2" : "order-1"}`}>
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

      {/* Label Area: Reveals based on hover or breakpoint. 
          Use order-1 for left expansion to place the label on the left of the icon. */}
      {(label || children) && (
        <span className={`whitespace-nowrap transition-all duration-300 ease-in-out overflow-hidden min-w-0 ${isLeft ? "order-1 pl-4" : "order-2 pr-4"} ${expandOnHover ? "max-w-0 group-hover:max-w-[300px] opacity-0 group-hover:opacity-100" : "max-w-[400px] opacity-100"} ${responsiveLabel ? "max-w-0 sm:max-w-[400px] opacity-0 sm:opacity-100" : ""}`}>
          <span className={`inline-flex items-center whitespace-nowrap ${isLeft ? "pr-2" : "pl-2"}`}>
            {label}
            {children}
          </span>
        </span>
      )}
    </button>
  )
}
