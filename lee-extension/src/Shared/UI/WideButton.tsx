import React, { type ReactNode } from "react"

export type WideButtonVariant =
  | "primary"
  | "secondary"
  | "outlined-secondary"
  | "salesforce"
  | "danger"
  | "danger-outline"
  | "success"
  | "success-outline"
  | "transparent"

type ButtonSize = "xs" | "sm" | "md" | "lg" | "xl"

type IconPosition = "inline" | "float"

interface WideButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: WideButtonVariant
  size?: ButtonSize
  icon?: ReactNode
  iconPosition?: IconPosition
  iconRight?: boolean
  label?: string
  loading?: boolean
}

export const WideButton: React.FC<WideButtonProps> = ({
  variant = "primary",
  size = "md",
  icon,
  iconPosition = "inline",
  iconRight = false,
  label,
  loading = false,
  className = "",
  disabled,
  children,
  ...props
}) => {

  const variantClasses: Record<WideButtonVariant, string> = {
    primary: "bg-brand-indigo text-white hover:bg-indigo-700 focus:ring-brand-indigo/20 shadow-indigo-100",
    secondary: "bg-brand-gray-light text-brand-gray hover:bg-gray-100 focus:ring-gray-100",
    "outlined-secondary": "bg-white border border-gray-200 text-brand-gray hover:bg-brand-gray-light hover:text-gray-600 focus:ring-gray-100",
    salesforce: "bg-blue-600 text-white hover:bg-blue-700 focus:ring-blue-100",
    danger: "bg-brand-rose text-white hover:bg-rose-600 focus:ring-rose-200",
    "danger-outline": "bg-transparent border border-brand-rose text-brand-rose hover:bg-brand-rose hover:text-white focus:ring-rose-200",
    success: "bg-brand-emerald text-white hover:bg-emerald-600 focus:ring-emerald-200",
    "success-outline": "bg-transparent border border-brand-emerald text-brand-emerald hover:bg-brand-emerald hover:text-white focus:ring-emerald-200",
    transparent: "bg-transparent text-brand-gray hover:bg-brand-gray-light hover:text-gray-600 focus:ring-gray-100"
  }

  const sizeClasses: Record<ButtonSize, { base: string; text: string; icon: string }> = {
    xs: { base: "h-7", text: "text-[10px]", icon: "w-4 h-4" },
    sm: { base: "h-8", text: "text-[11px]", icon: "w-4 h-4" },
    md: { base: "h-9", text: "text-xs", icon: "w-5 h-5" },
    lg: { base: "h-11", text: "text-xs", icon: "w-6 h-6" },
    xl: { base: "h-14", text: "text-xs", icon: "w-7 h-7" }
  }

  const currentSize = sizeClasses[size]
  const baseClasses = `group flex items-center justify-center w-full ${currentSize.base} ${currentSize.text} rounded-full font-semibold transition-all duration-200 ease-in-out shadow-sm outline-none focus:ring-2 disabled:opacity-70 disabled:cursor-not-allowed`

  const iconLayout: Record<IconPosition, { wrapper: string; icon: string; label: string }> = {
    inline: {
      wrapper: "flex items-center justify-center space-x-2",
      icon: "flex-shrink-0 flex items-center justify-center",
      label: "truncate"
    },
    float: {
      wrapper: "relative flex items-center justify-center w-full",
      icon: "flex-shrink-0 flex items-center justify-center absolute left-4",
      label: "truncate mx-auto"
    }
  }

  return (
    <button
      disabled={disabled || loading}
      className={`${baseClasses} ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {loading ? (
        <div className="flex items-center justify-center space-x-2">
          <div className={`${size === "xs" || size === "sm" ? "w-4 h-4" : "w-5 h-5"} border-2 border-current border-t-transparent rounded-full animate-spin`}></div>
          {label && <span className="opacity-80">Please wait...</span>}
        </div>
      ) : (
        <div className={`${iconLayout[iconPosition].wrapper} ${iconRight && iconPosition === "inline" ? "flex-row-reverse space-x-reverse" : ""}`}>
          {icon && <span className={iconLayout[iconPosition].icon}>{icon}</span>}
          <span className={iconLayout[iconPosition].label}>{label || children}</span>
        </div>
      )}
    </button>
  )
}
