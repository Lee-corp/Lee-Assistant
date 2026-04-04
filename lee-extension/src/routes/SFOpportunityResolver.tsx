import { useCallback, useEffect, useRef, useState } from "react"

import { getOpportunityBySalesforceId } from "~Shared/Api"
import { useAuthContext, useUserContext } from "~Shared/Context"
import { useRouting } from "~Shared/Context/RoutingContext"

interface ResolverState {
  sfId?: string
}

const LAST_RESOLVED_KEY = "last-resolved-sf-id"

export const SFOpportunityResolver = () => {
  const { navigate, state } = useRouting<ResolverState>()
  const { isValidating } = useAuthContext()
  const { user, isLoading: isLoadingUser } = useUserContext()
  const [isSearching, setIsSearching] = useState(false)
  const [notFound, setNotFound] = useState(false)

  const sfIdRef = useRef<string>(state?.sfId ?? "")
  const hasNavigatedRef = useRef(false)

  const sfId = sfIdRef.current

  const findOpportunity = useCallback(async () => {
    setIsSearching(true)
    try {
      const found = await getOpportunityBySalesforceId(sfId)

      if (found) {
        hasNavigatedRef.current = true
        chrome.storage.local.remove(LAST_RESOLVED_KEY).catch(() => {})
        
        navigate("/chat", { state: { opportunity: found } as never })
      } else {
        setNotFound(true)
        setTimeout(() => navigate("/opportunities"), 3000)
      }
    } catch (e) {
      console.error("SFOpportunityResolver error:", e)
      setNotFound(true)
      setTimeout(() => navigate("/opportunities"), 3000)
    } finally {
      setIsSearching(false)
    }
  }, [sfId, navigate])

  useEffect(() => {
    if (hasNavigatedRef.current) return

    if (isValidating || isLoadingUser) return

    if (!sfId) {
      navigate("/")
      return
    }

    if (!user || !user.isConnectedToSF) {
      navigate("/")
      return
    }

    if (!isSearching && !notFound) {
      findOpportunity()
    }
  }, [
    user,
    isValidating,
    isLoadingUser,
    sfId,
    isSearching,
    notFound,
    navigate,
    findOpportunity
  ])

  if (notFound) {
    return (
      <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 items-center justify-center p-8 text-center">
        <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4 shadow-sm">
          <svg
            className="w-8 h-8 text-red-500"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"
            />
          </svg>
        </div>
        <h3 className="text-xl font-bold text-gray-800 mb-2">
          Opportunity Not Found
        </h3>
        <p className="text-gray-600 mb-1">
          We couldn't find this opportunity in your synced data.
        </p>
        <p className="text-gray-400 text-xs font-mono mb-4">SF ID: {sfId}</p>
        <p className="text-gray-500 text-sm">
          Try syncing your Salesforce account first. Redirecting...
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 items-center justify-center">
      <div className="w-16 h-16 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mb-6"></div>
      <h3 className="text-xl font-semibold text-gray-800 mb-2">
        Locating Opportunity...
      </h3>
      <p className="text-gray-500">Looking up your Salesforce data</p>
    </div>
  )
}
