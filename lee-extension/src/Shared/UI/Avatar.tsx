import React from "react"

interface AvatarProps {
  src?: string
  name: string
  size?: "xs" | "sm" | "md" | "lg"
  className?: string
}

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = "sm",
  className = ""
}) => {
  const sizeClasses = {
    xs: "w-6 h-6 text-[10px]",
    sm: "w-8 h-8 text-xs",
    md: "w-10 h-10 text-sm",
    lg: "w-12 h-12 text-base"
  }

  const words = name.trim().split(/\s+/)
  const firstInitial = words[0]?.[0]?.match(/[a-zA-Z]/) ? words[0][0].toUpperCase() : ""
  
  // Only add second initial if the second word starts with a letter
  const secondInitial = words[1]?.[0]?.match(/[a-zA-Z]/) ? words[1][0].toUpperCase() : ""
  
  const initials = (firstInitial + secondInitial).slice(0, 2) || "?"

  // A nice subtle background color based on the name length or similar for variation
  const bgColors = [
    "bg-brand-indigo/10 text-brand-indigo",
    "bg-brand-emerald/10 text-brand-emerald",
    "bg-brand-rose/10 text-brand-rose",
    "bg-amber-500/10 text-amber-600",
    "bg-blue-500/10 text-blue-600"
  ]
  const bgColor = bgColors[name.length % bgColors.length]

  return (
    <div
      className={`
        relative 
        flex-shrink-0 
        flex items-center justify-center 
        rounded-xl 
        overflow-hidden 
        font-bold 
        tracking-tighter
        ${sizeClasses[size]} 
        ${!src ? bgColor : "bg-gray-100"} 
        ${className}
      `}
    >
      {src ? (
        <img
          src={src}
          alt={name}
          className="w-full h-full object-cover"
          onError={(e) => {
            // Fallback to initials if image fails to load
            const target = e.target as HTMLImageElement
            target.style.display = "none"
            target.parentElement?.classList.add(...bgColor.split(" "))
          }}
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  )
}
