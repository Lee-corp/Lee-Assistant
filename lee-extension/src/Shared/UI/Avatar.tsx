import React from "react"
import { getCachedLogo, setCachedLogo } from "~Shared/utils"


interface AvatarProps {
  src?: string | string[]
  name: string
  size?: "xs" | "sm" | "md" | "lg"
  className?: string
}

export const Avatar = ({
  src,
  name,
  size = "sm",
  className = ""
}: AvatarProps) => {
  const srcList = React.useMemo(() => {
    if (!src) return []
    return Array.isArray(src) ? src : [src]
  }, [src])

  // Check cache to avoid flickering on re-mount
  const cachedResult = React.useMemo(() => getCachedLogo(name), [name])

  const [currentSrcIndex, setCurrentSrcIndex] = React.useState(0)
  const [isLoading, setIsLoading] = React.useState(() => {
    // If we already know the result (success or fail), don't show skeleton
    if (cachedResult !== undefined) return false
    return srcList.length > 0
  })
  const [hasFailedAll, setHasFailedAll] = React.useState(cachedResult === null)

  React.useEffect(() => {
    const cached = getCachedLogo(name)
    setCurrentSrcIndex(0)
    setIsLoading(cached === undefined && srcList.length > 0)
    setHasFailedAll(cached === null)
  }, [srcList, name])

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

  // Define refined color palettes for initials
  const palettes = [
    { bg: "bg-brand-indigo/10", text: "text-brand-indigo", border: "border-brand-indigo/20" },
    { bg: "bg-brand-emerald/10", text: "text-brand-emerald", border: "border-brand-emerald/20" },
    { bg: "bg-brand-rose/10", text: "text-brand-rose", border: "border-brand-rose/20" },
    { bg: "bg-amber-500/10", text: "text-amber-600", border: "border-amber-500/20" },
    { bg: "bg-blue-500/10", text: "text-blue-600", border: "border-blue-500/20" }
  ]
  const palette = palettes[name.length % palettes.length]

  // Priority: 1. Cached URL, 2. Discovery List
  const activeSrc = typeof cachedResult === "string" ? cachedResult : srcList[currentSrcIndex]
  const showImage = !!activeSrc && !hasFailedAll

  const handleError = () => {
    // If using a cached URL that fails (unlikely but possible), clear it and try explorer
    if (typeof cachedResult === "string") {
      setCachedLogo(name, undefined as any) // Reset cache to try discovery
      window.location.reload() // A bit aggressive, but ensures fresh start. 
      // Better: just trigger discovery again.
      return
    }

    if (currentSrcIndex + 1 < srcList.length) {
      setCurrentSrcIndex(prev => prev + 1)
    } else {
      setHasFailedAll(true)
      setIsLoading(false)
      setCachedLogo(name, null) // Cache the total failure
    }
  }

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    const target = e.target as HTMLImageElement
    
    // Google's fallback globe is exactly 16x16 even when sz=128 is requested.
    const isGoogleFallback = 
      target.src.includes("google.com/s2/favicons") && 
      target.naturalWidth <= 16

    if (isGoogleFallback) {
      handleError()
    } else {
      setIsLoading(false)
      // Save successful URL to cache
      setCachedLogo(name, target.src)
    }
  }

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
        ${!showImage ? `${palette.bg} ${palette.text} ${palette.border} border` : "bg-gray-100 border border-gray-100"} 
        ${className}
      `}
    >
      {/* Skeleton / Shimmer Loader */}
      {isLoading && (
        <div className="absolute inset-0 z-20 shimmer" />
      )}

      {showImage ? (
        <img
          src={activeSrc}
          alt={name}
          className={`w-full h-full object-cover transition-opacity duration-300 ${isLoading ? "opacity-0" : "opacity-100"}`}
          onLoad={handleLoad}
          onError={handleError}
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  )
}
