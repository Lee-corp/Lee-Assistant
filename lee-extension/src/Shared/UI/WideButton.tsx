import React, { type ReactNode } from "react"

export type WideButtonVariant =
  | "primary"
  | "secondary"
  | "outlined-secondary"
  | "salesforce"
  | "danger"
  | "success"
  | "transparent"

interface WideButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: WideButtonVariant
  icon?: ReactNode
  iconRight?: boolean
  label?: string
  loading?: boolean
}

export const WideButton: React.FC<WideButtonProps> = ({
  variant = "primary",
  icon,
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
    success: "bg-brand-emerald text-white hover:bg-emerald-600 focus:ring-emerald-200",
    transparent: "bg-transparent text-brand-gray hover:bg-brand-gray-light hover:text-gray-600 focus:ring-gray-100"
  }

  const baseClasses = "group flex items-center justify-center w-full h-9 rounded-full text-xs font-bold transition-all duration-200 ease-in-out shadow-sm outline-none focus:ring-2 disabled:opacity-70 disabled:cursor-not-allowed"

  return (
    <button
      disabled={disabled || loading}
      className={`${baseClasses} ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {loading ? (
        <div className="flex items-center justify-center space-x-2">
          <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
          {label && <span className="opacity-80">Please wait...</span>}
        </div>
      ) : (
        <div className={`flex items-center justify-center space-x-2 ${iconRight ? "flex-row-reverse space-x-reverse" : ""}`}>
          {icon && <span className="flex-shrink-0 flex items-center justify-center">{icon}</span>}
          <span className="truncate">{label || children}</span>
        </div>
      )}
    </button>
  )
}
