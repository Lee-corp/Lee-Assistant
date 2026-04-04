import { useEffect, useState } from "react"

export const BIG_SCREEN_WIDTH = 801

/**
 * Utility to check if the current screen is "Big" (>= 801px)
 * Use as a simple function for one-off checks: isBigScreen()
 * Or as a hook for reactive UI: useIsBigScreen()
 */
export const isBigScreen = () => {
  if (typeof window === "undefined") return true
  return window.innerWidth >= BIG_SCREEN_WIDTH
}

export const useIsBigScreen = () => {
  const [isBig, setIsBig] = useState(isBigScreen())

  useEffect(() => {
    const handleResize = () => {
      setIsBig(isBigScreen())
    }

    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  return isBig
}
