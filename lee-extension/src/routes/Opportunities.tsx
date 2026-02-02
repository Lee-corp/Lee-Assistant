import { useEffect, useMemo, useRef, useState } from "react"

import {
  filterLabels,
  type AllFilters,
  type AppliedFilters,
  type OpportunityQuery,
  type Sort
} from "~Shared/Api"
import { useAuthContext, useSync, useUserContext } from "~Shared/Context"
import { useRouting } from "~Shared/Context/RoutingContext"
import { useDebounce, useOpportunities } from "~Shared/Hooks"

export const Opportunities = () => {
  const { navigate } = useRouting()
  const [searchQuery, setSearchQuery] = useState<string | undefined>()
  const debouncedSearchQuery = useDebounce(searchQuery, 500) // Debounce search with 500ms delay
  const [statusFilter, setStatusFilter] = useState<AllFilters>("all")
  const [sort, setSort] = useState<Sort>({
    sortBy: "creationDate",
    sortOrder: "DESC"
  })
  const [showFilters, setShowFilters] = useState(false)

  const observerTarget = useRef<HTMLDivElement>(null)

  const { user, isLoading, isFetching } = useUserContext()
  const { logout } = useAuthContext()

  const filters: OpportunityQuery = useMemo(
    () => ({
      filters: (Object.keys(filterLabels) as AllFilters[])
        .filter((key) => key !== "all")
        .reduce(
          (acc, key) => ({
            ...acc,
            [key]: statusFilter === key
          }),
          {} as AppliedFilters
        ),
      sort: sort,
      search: debouncedSearchQuery
    }),
    [statusFilter, sort, debouncedSearchQuery]
  )

  const {
    opportunities,
    loadingOpportunities,
    fetchNextPage,
    isFetchingNextPage,
    hasMore,
    total
  } = useOpportunities({
    enabled: !isLoading,
    filters
  })

  const { isSyncing, progress, startSync, error: syncError } = useSync()

  const isInitialLoading = isLoading || isFetching || loadingOpportunities

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0].isIntersecting &&
          hasMore &&
          !isFetchingNextPage &&
          !isInitialLoading
        ) {
          fetchNextPage()
        }
      },
      { threshold: 0.1 } // Trigger when 10% of the element is visible
    )

    const currentTarget = observerTarget.current
    if (currentTarget) {
      observer.observe(currentTarget)
    }

    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget)
      }
    }
  }, [fetchNextPage, hasMore, isFetchingNextPage, isInitialLoading])

  const handleDisconnect = async () => {
    await logout()
    navigate("/signin")
  }

  const handleSync = () => {
    startSync()
  }

  const handleReconnect = () => {
    navigate("/connect")
  }

  const handleConnect = () => {
    navigate("/connect")
  }

  const handleSalesforce = () => {
    !isConnectedToSF
      ? handleConnect()
      : isSyncError
        ? handleReconnect()
        : handleSync()
  }

  const isSyncError = !!syncError
  const isSyncLoading = isSyncing
  const isConnectedToSF = user?.isConnectedToSF ?? false

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="bg-white/80 backdrop-blur-sm border-b border-gray-200/50 px-6 py-4">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center space-x-3">
            <img
              src={require("/assets/icon.png")}
              alt="icon"
              className="w-8 h-8 rounded-full shadow-md"
            />
            <div>
              <h1 className="text-2xl font-bold text-gray-800">
                Opportunities
              </h1>
              <p className="text-sm text-gray-500">
                {isInitialLoading ? (
                  "Loading opportunities..."
                ) : searchQuery !== debouncedSearchQuery ? (
                  <span className="flex items-center gap-1">
                    <span className="inline-block w-3 h-3 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></span>
                    Searching...
                  </span>
                ) : debouncedSearchQuery ? (
                  `${total} opportunities matching "${debouncedSearchQuery}"`
                ) : (
                  `${total} total`
                )}
              </p>
            </div>
          </div>

          <div className="flex space-x-3 min-w-0">
            <button
              onClick={handleSalesforce}
              disabled={isInitialLoading || (isConnectedToSF && isSyncLoading)}
              className={`h-11 px-4 rounded-full font-semibold transition-all duration-200 focus:outline-none focus:ring-4 transform hover:scale-105 flex items-center gap-2 shadow-lg min-w-0 relative overflow-hidden ${
                !isConnectedToSF
                  ? "bg-gradient-to-r from-blue-600 to-blue-700 text-white hover:from-blue-700 hover:to-blue-800 focus:ring-blue-300"
                  : isSyncError
                    ? "bg-gradient-to-r from-red-500 to-red-600 text-white hover:from-red-600 hover:to-red-700 focus:ring-red-300"
                    : isSyncLoading
                      ? "bg-gray-600 text-white cursor-not-allowed"
                      : "bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:from-indigo-700 hover:to-purple-700 focus:ring-indigo-300"
              }`}>
              <span className="relative z-10 flex items-center gap-2">
                <img
                  src={require("../../assets/salesforce.svg")}
                  alt="Salesforce"
                  className="w-5 h-5"
                />
                {isSyncLoading && (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin flex-shrink-0"></div>
                )}
                <span className="truncate">
                  {!isConnectedToSF
                    ? "Connect"
                    : isSyncError
                      ? "Reconnect"
                      : isSyncLoading
                        ? progress > 0
                          ? `${progress}%`
                          : "Starting..."
                        : "Sync"}
                </span>
              </span>
            </button>

            <button
              onClick={handleDisconnect}
              className={`h-11 px-4 bg-gray-100 text-gray-700 font-semibold rounded-full focus:outline-none focus:ring-4 focus:ring-gray-300 transition-all duration-200 flex items-center justify-center min-w-0 ${
                isInitialLoading
                  ? "cursor-not-allowed opacity-70"
                  : "hover:bg-gray-200 hover:scale-105"
              }`}>
              <span className="truncate">Log out</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 mb-4">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <svg
                className="h-5 w-5 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
            </div>
            <input
              type="text"
              placeholder="Search opportunities..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-gray-100 rounded-2xl border-0 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all duration-300 placeholder-gray-500 text-gray-800"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-gray-600 transition-colors duration-200">
                <svg
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            )}
          </div>

          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`p-3 bg-gray-100 rounded-2xl transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 flex-shrink-0 ${
              isInitialLoading
                ? "opacity-70 cursor-not-allowed"
                : "hover:bg-gray-200"
            }`}
            disabled={isInitialLoading}
            title={showFilters ? "Hide filters" : "Show filters"}>
            <svg
              className="h-5 w-5 text-gray-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"
              />
            </svg>
          </button>
        </div>

        {showFilters && (
          <div className="flex flex-col gap-3 min-w-[400px] mb-4">
            <div className="flex items-start gap-2 flex-wrap">
              <span className="text-sm font-medium text-gray-600 whitespace-nowrap pt-2">
                Filter:
              </span>
              <div className="flex gap-2 flex-wrap flex-1">
                {Object.entries(filterLabels).map(([value, label]) => (
                  <button
                    key={value}
                    onClick={() => setStatusFilter(value as any)}
                    className={`px-3 py-2 rounded-full text-xs font-medium transition-all duration-200 whitespace-nowrap ${
                      statusFilter === value
                        ? "bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    } ${isInitialLoading ? "opacity-70 cursor-not-allowed hover:!bg-gray-100" : ""}`}
                    disabled={isInitialLoading}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-gray-600 whitespace-nowrap">
                Sort:
              </span>
              <div className="flex gap-2 flex-1">
                <select
                  value={sort.sortBy}
                  onChange={(e) =>
                    setSort((prev) => ({
                      ...prev,
                      sortBy: e.target.value as any
                    }))
                  }
                  className={`flex-1 px-3 py-2 bg-gray-100 rounded-full text-xs font-medium text-gray-700 border-0 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all duration-200 cursor-pointer ${
                    isInitialLoading ? "opacity-70 cursor-not-allowed" : ""
                  }`}
                  disabled={isInitialLoading}>
                  <option value="closeDate">Close Date</option>
                  <option value="creationDate">Created Date</option>
                  <option value="amount">Amount</option>
                  <option value="probability">Probability</option>
                  <option value="name">Name</option>
                  <option value="stage">Stage</option>
                </select>
                <button
                  onClick={() =>
                    setSort((prev) => ({
                      ...prev,
                      sortOrder: prev.sortOrder === "ASC" ? "DESC" : "ASC"
                    }))
                  }
                  className={`p-2 bg-gray-100 rounded-full transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 flex-shrink-0 ${
                    isInitialLoading
                      ? "opacity-70 cursor-not-allowed"
                      : "hover:bg-gray-200"
                  }`}
                  disabled={isInitialLoading}
                  title={sort.sortOrder === "ASC" ? "Ascending" : "Descending"}>
                  <svg
                    className={`w-5 h-5 text-gray-600 transition-transform duration-200 ${sort.sortOrder === "ASC" ? "rotate-180" : ""}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 9l-7 7-7-7"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {isSyncError && (
        <div className="mx-6 mt-4 p-4 bg-red-50 border-l-4 border-red-500 rounded-r-2xl shadow-sm">
          <div className="flex items-center">
            <svg
              className="w-5 h-5 mr-3 text-red-500"
              fill="currentColor"
              viewBox="0 0 20 20">
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                clipRule="evenodd"
              />
            </svg>
            <div>
              <p className="font-semibold text-red-700">Sync Error</p>
              <p className="text-red-600 text-sm">
                Unable to sync with Salesforce. Please reconnect.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 p-6 overflow-y-auto">
        {isInitialLoading ? (
          <div className="mx-auto flex w-full flex-wrap justify-center gap-6 sm:justify-start">
            {Array.from({ length: 10 }).map((_, index) => (
              <div
                key={index}
                className="group relative flex min-h-[200px] max-w-[600px] w-full flex-col justify-between overflow-hidden rounded-3xl border border-gray-100 bg-white p-6 shadow-md animate-pulse">
                <div className="flex flex-1 flex-col justify-between">
                  <div className="space-y-4">
                    <div className="h-5 w-1/2 rounded-full bg-gray-200"></div>
                    <div className="flex gap-2">
                      <div className="h-6 w-24 rounded-full bg-gray-200"></div>
                      <div className="h-6 w-20 rounded-full bg-gray-100"></div>
                    </div>
                    <div className="h-4 w-3/4 rounded-full bg-gray-200"></div>
                    <div className="h-4 w-1/2 rounded-full bg-gray-100"></div>
                  </div>
                  <div className="mt-6 h-10 w-10 self-end rounded-full bg-gray-200"></div>
                </div>
              </div>
            ))}
          </div>
        ) : opportunities && opportunities.length > 0 ? (
          <div className="mx-auto flex w-full flex-wrap justify-center gap-6 sm:justify-start">
            {opportunities.map((opportunity) => (
              <div
                key={opportunity.id}
                onClick={() => navigate(`/chat`, { state: { opportunity } })}
                className="group relative flex min-h-[200px] max-w-[600px] w-full flex-col justify-between overflow-hidden rounded-3xl border border-gray-100 bg-white p-6 shadow-md transition-all duration-200 hover:scale-[1.01] hover:shadow-xl cursor-pointer">
                <div className="flex flex-1 flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="mb-3 text-lg font-bold text-gray-800 transition-colors duration-200 group-hover:text-indigo-600">
                        {opportunity.name}
                      </h3>
                      <svg
                        className="h-6 w-6 flex-shrink-0 text-gray-400 transition-colors duration-200 group-hover:text-indigo-500"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 5l7 7-7 7"
                        />
                      </svg>
                    </div>
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-medium text-indigo-800">
                          {opportunity.stage}
                        </span>
                        {opportunity.type && (
                          <span className="inline-flex items-center rounded-full bg-purple-100 px-2 py-1 text-xs font-medium text-purple-800">
                            {opportunity.type}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-medium text-gray-600">
                        <span className="text-gray-500">Client:</span>{" "}
                        {opportunity.clientName || "Not specified"}
                      </p>
                      {opportunity.amount && (
                        <p className="text-sm font-medium text-gray-600">
                          <span className="text-gray-500">Value:</span>{" "}
                          {new Intl.NumberFormat("en-US", {
                            style: "currency",
                            currency: "USD"
                          }).format(opportunity.amount)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {opportunity.messageCount !== undefined &&
                  opportunity.messageCount > 0 && (
                    <div className="absolute bottom-4 right-4 flex items-center gap-1.5 bg-indigo-600 text-white rounded-full px-2.5 py-1.5 shadow-lg">
                      <svg
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                        />
                      </svg>
                      <span className="text-xs font-semibold">
                        {opportunity.messageCount}
                      </span>
                    </div>
                  )}
              </div>
            ))}

            <div ref={observerTarget} className="w-full">
              {isFetchingNextPage && (
                <div className="mx-auto flex w-full flex-wrap justify-center gap-6 sm:justify-start">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div
                      key={`skeleton-${index}`}
                      className="group relative flex min-h-[200px] max-w-[600px] w-full flex-col justify-between overflow-hidden rounded-3xl border border-gray-100 bg-white p-6 shadow-md animate-pulse">
                      <div className="flex flex-1 flex-col justify-between">
                        <div className="space-y-4">
                          <div className="h-5 w-1/2 rounded-full bg-gray-200"></div>
                          <div className="flex gap-2">
                            <div className="h-6 w-24 rounded-full bg-gray-200"></div>
                            <div className="h-6 w-20 rounded-full bg-gray-100"></div>
                          </div>
                          <div className="h-4 w-3/4 rounded-full bg-gray-200"></div>
                          <div className="h-4 w-1/2 rounded-full bg-gray-100"></div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : debouncedSearchQuery && total === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <svg
                className="w-16 h-16 text-gray-300 mx-auto mb-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <h3 className="text-lg font-semibold text-gray-800 mb-2">
                No opportunities found
              </h3>
              <p className="text-gray-500 mb-4">
                No opportunities match "
                <span className="font-semibold text-gray-700">
                  {debouncedSearchQuery}
                </span>
                ". Try a different search term.
              </p>
              <button
                onClick={() => setSearchQuery("")}
                className="px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none focus:ring-4 focus:ring-indigo-300 transition-all duration-200 hover:scale-105 shadow-lg">
                Clear Search
              </button>
            </div>
          </div>
        ) : (
          // No opportunities at all state
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <svg
                className="w-16 h-16 text-gray-300 mx-auto mb-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1}
                  d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                />
              </svg>
              <h3 className="text-lg font-semibold text-gray-800 mb-2">
                No opportunities found
              </h3>
              <p className="text-gray-500 mb-4">
                Try Connecting with Salesforce to load your opportunities.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
