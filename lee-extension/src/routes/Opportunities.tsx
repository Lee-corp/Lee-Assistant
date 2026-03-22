import { useEffect, useMemo, useRef, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  createOpportunity,
  filterLabels,
  type AllFilters,
  type AppliedFilters,
  type OpportunityQuery,
  type OpportunitySource,
  type Sort
} from "~Shared/Api"
import { useAuthContext, useSync, useUserContext } from "~Shared/Context"
import { OpportunityForm } from "~Shared/UI";
import { useRouting } from "~Shared/Context/RoutingContext"
import { useDebounce, useOpportunities } from "~Shared/Hooks"
import type { CreateOpportunityDto } from "~Shared/Types";

const sourceLabels: Record<OpportunitySource, string> = {
  all: 'All Sources',
  salesforce: 'Salesforce',
  standalone: 'Manual',
};

export const Opportunities = () => {
  const { navigate } = useRouting()
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState<string | undefined>()
  const debouncedSearchQuery = useDebounce(searchQuery, 500); // Debounce search with 500ms delay
  const [statusFilter, setStatusFilter] = useState<AllFilters>('all');
  const [sourceFilter, setSourceFilter] = useState<OpportunitySource>('all');
  const [sort, setSort] = useState<Sort>({
    sortBy: "creationDate",
    sortOrder: "DESC"
  })
  const [showFilters, setShowFilters] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  const observerTarget = useRef<HTMLDivElement>(null)

  const { user, isLoading, isFetching } = useUserContext()
  const { logout } = useAuthContext()

  // Create opportunity mutation
  const { mutate: createOpp, isPending: isCreating } = useMutation({
    mutationFn: createOpportunity,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['opportunities'] });
      setShowCreateModal(false);
    },
  });

  const handleCreateOpportunity = (data: CreateOpportunityDto) => {
    createOpp(data);
  };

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
      search: debouncedSearchQuery,
      source: sourceFilter,
    }),
    [statusFilter, sort, debouncedSearchQuery, sourceFilter]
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
          <div className="flex space-x-2 sm:space-x-3 min-w-0">
            <button
              onClick={() => navigate('/alerts')}
              className="h-11 px-3 sm:px-4 rounded-full font-semibold transition-all duration-200 focus:outline-none focus:ring-4 transform hover:scale-105 flex items-center justify-center gap-2 shadow-lg min-w-0 bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 focus:ring-amber-200"
              title="Alerts"
            >
              <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              <span className="hidden sm:inline">Alerts</span>
            </button>

            <button
              onClick={() => navigate('/create-opportunity')}
              disabled={isInitialLoading}
              className={`h-11 px-3 sm:px-4 rounded-full font-semibold transition-all duration-200 focus:outline-none focus:ring-4 transform hover:scale-105 flex items-center justify-center gap-2 shadow-lg min-w-0 bg-gradient-to-r from-green-500 to-emerald-600 text-white hover:from-green-600 hover:to-emerald-700 focus:ring-green-300 ${
                isInitialLoading ? 'opacity-70 cursor-not-allowed' : ''
              }`}
              title="Create Opportunity"
            >
              <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              <span className="hidden sm:inline">Create</span>
            </button>

            {/* Settings Dropdown (Sync & Logout) */}
            <div className="relative">
              <button
                onClick={() => setShowMenu(!showMenu)}
                onBlur={() => setTimeout(() => setShowMenu(false), 200)}
                className="h-11 px-3 sm:px-4 rounded-full font-semibold transition-all duration-200 focus:outline-none focus:ring-4 transform hover:scale-105 flex items-center justify-center gap-2 shadow-sm min-w-0 bg-gray-100 text-gray-700 hover:bg-gray-200 focus:ring-gray-300"
                title="Options"
              >
                <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
                </svg>
              </button>

              {showMenu && (
                <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden z-50 transform origin-top-right transition-all">
                  <button
                    onClick={handleSalesforce}
                    disabled={isInitialLoading || (isConnectedToSF && isSyncLoading)}
                    className="w-full flex items-center px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSyncLoading ? (
                      <div className="w-4 h-4 mr-3 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin flex-shrink-0"></div>
                    ) : (
                      <svg className="w-4 h-4 mr-3 flex-shrink-0 text-indigo-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                    )}
                    <span className="font-medium flex-1 text-left">
                      {!isConnectedToSF
                        ? 'Connect SF'
                        : isSyncError
                          ? 'Reconnect SF'
                          : isSyncLoading
                            ? `Syncing... ${progress > 0 ? progress + '%' : ''}`
                            : 'Sync Salesforce'
                      }
                    </span>
                  </button>

                  <button
                    onClick={handleDisconnect}
                    className="w-full flex items-center px-4 py-3 text-sm text-red-600 hover:bg-red-50 focus:outline-none border-t border-gray-100"
                  >
                    <svg className="w-4 h-4 mr-3 flex-shrink-0 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                    <span className="font-medium flex-1 text-left">Log out</span>
                  </button>
                </div>
              )}
            </div>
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

          {/* Source Filter */}
          <div className="flex items-start gap-2 flex-wrap">
            <span className="text-sm font-medium text-gray-600 whitespace-nowrap pt-2">Source:</span>
            <div className="flex gap-2 flex-wrap flex-1">
              {(Object.entries(sourceLabels) as [OpportunitySource, string][]).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setSourceFilter(value)}
                  className={`px-3 py-2 rounded-full text-xs font-medium transition-all duration-200 whitespace-nowrap ${
                    sourceFilter === value
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  } ${isInitialLoading ? 'opacity-70 cursor-not-allowed hover:!bg-gray-100' : ''}`}
                  disabled={isInitialLoading}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Sort Dropdown */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium text-gray-600 whitespace-nowrap">Sort:</span>
            <div className="flex gap-2 flex-1">
              <select
                value={sort.sortBy}
                onChange={(e) => setSort(prev => ({...prev, sortBy: e.target.value as any}))}
                className={`flex-1 px-3 py-2 bg-gray-100 rounded-full text-xs font-medium text-gray-700 border-0 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all duration-200 cursor-pointer ${
                  isInitialLoading ? 'opacity-70 cursor-not-allowed' : ''
                }`}
                disabled={isInitialLoading}
              >
                <option value="closeDate">Close Date</option>
                <option value="creationDate">Created Date</option>
                <option value="amount">Amount</option>
                <option value="probability">Probability</option>
                <option value="name">Name</option>
                <option value="stage">Stage</option>
              </select>
              <button
                onClick={() => setSort(prev => ({...prev, sortOrder: prev.sortOrder === 'ASC' ? 'DESC' : 'ASC'}))}
                className={`p-2 bg-gray-100 rounded-full transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 flex-shrink-0 ${
                  isInitialLoading ? 'opacity-70 cursor-not-allowed' : 'hover:bg-gray-200'
                }`}
                disabled={isInitialLoading}
                title={sort.sortOrder === 'ASC' ? 'Ascending' : 'Descending'}
              >
                <svg
                  className={`w-5 h-5 text-gray-600 transition-transform duration-200 ${sort.sortOrder === 'ASC' ? 'rotate-180' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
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
                        <span className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${
                          opportunity.salesforceOpportunityId
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {opportunity.salesforceOpportunityId ? 'Salesforce' : 'Manual'}
                        </span>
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
            <div className="text-center max-w-md">
              <svg className="w-16 h-16 text-gray-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              <h3 className="text-lg font-semibold text-gray-800 mb-2">
                {isConnectedToSF ? 'No opportunities found' : 'Get started with your first opportunity'}
              </h3>
              <p className="text-gray-500 mb-4">
                {isConnectedToSF
                  ? 'Sync with Salesforce or create one manually.'
                  : 'Create your first opportunity manually, or connect Salesforce to import existing opportunities.'}
              </p>
              <div className="flex gap-3 justify-center flex-wrap">
                <button
                  onClick={() => navigate('/create-opportunity')}
                  className="px-6 py-3 bg-gradient-to-r from-green-500 to-emerald-600 text-white font-semibold rounded-full hover:from-green-600 hover:to-emerald-700 focus:outline-none focus:ring-4 focus:ring-green-300 transition-all duration-200 hover:scale-105 shadow-lg"
                >
                  Create Opportunity
                </button>
                {isConnectedToSF ? (
                  <button
                    onClick={handleSync}
                    className="px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none focus:ring-4 focus:ring-indigo-300 transition-all duration-200 hover:scale-105 shadow-lg"
                  >
                    Sync Salesforce
                  </button>
                ) : (
                  <button
                    onClick={handleReconnect}
                    className="px-6 py-3 bg-gradient-to-r from-blue-500 to-blue-600 text-white font-semibold rounded-full hover:from-blue-600 hover:to-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-300 transition-all duration-200 hover:scale-105 shadow-lg"
                  >
                    Connect Salesforce
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

    </div>
  )
}
