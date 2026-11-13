import React, { createContext, useContext, useEffect, useMemo } from "react"

import { getOpportunities } from "~Shared/Api"
import { useAuthContext } from "./AuthContext"
import { useUserContext } from "./UserContext"
import {
  useOpportunities,
  useOpportunitiesFilter,
  useSearch
} from "~Shared/Hooks"
import type { Opportunity } from "~Shared/Types"

interface OpportunitiesContextValue {
  // Search
  searchQuery: string | undefined
  setSearchQuery: (query: string | undefined) => void
  debouncedSearchQuery: string | undefined
  resetSearchQuery: () => void

  // Filters
  filters: any
  setFilters: (newFilters: any) => void
  queryFilters: any
  resetFilters: () => void

  // Opportunities Data
  opportunities: Opportunity[]
  total: number
  hasMore: boolean
  isFetchingNextPage: boolean
  fetchNextPage: () => void

  // States
  isInitialLoading: boolean
  isConnectedToSF: boolean

  // Scroll Position
  scrollPosition: number
  setScrollPosition: (pos: number) => void
}

const OpportunitiesContext = createContext<OpportunitiesContextValue | undefined>(
  undefined
)

export const OpportunitiesProvider: React.FC<{
  children: React.ReactNode
}> = ({ children }) => {

  //TODO : useQueryParams Handler here when it will be available

  const { isAuthenticated } = useAuthContext()
  const { isConnectedToSF, isLoading, isFetching } = useUserContext()

  const { searchQuery, setSearchQuery, debouncedSearchQuery, resetSearchQuery } =
    useSearch()
  const { filters, setFilters, queryFilters, resetFilters } = useOpportunitiesFilter()

  useEffect(() => {
    if (!isAuthenticated) return

    // Only attempt to set default to discussed if we are currently on "all"
    if (filters.status === "all" && filters.source === "all") {
      const checkDiscussed = async () => {
        try {
          const res = await getOpportunities({
            filters: {
              discussed: true,
              mine: false,
              open: false,
              closed: false,
              won: false
            },
            sort: filters.sort,
            limit: 1
          })
          if (res.total > 0) {
            setFilters({ status: "discussed" })
          }
        } catch (err) {
          // Fallback to "all" (which is current state)
          console.error("Failed to check discussed opportunities", err)
        }
      }
      checkDiscussed()
    }
    // Run once the user is authenticated to establish the initial default.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated])

  const {
    opportunities,
    loadingOpportunities,
    fetchNextPage,
    isFetchingNextPage,
    hasMore,
    total
  } = useOpportunities({
    enabled: !isLoading,
    filters: { ...queryFilters, search: debouncedSearchQuery }
  })

  const isInitialLoading = isLoading || isFetching || loadingOpportunities

  const [scrollPosition, setScrollPosition] = React.useState(0)

  const value: OpportunitiesContextValue = useMemo(
    () => ({
      searchQuery,
      setSearchQuery,
      debouncedSearchQuery,
      resetSearchQuery,
      filters,
      setFilters,
      queryFilters,
      resetFilters,
      opportunities: opportunities ?? [],
      total,
      hasMore,
      isFetchingNextPage,
      fetchNextPage,
      isInitialLoading,
      isConnectedToSF,
      scrollPosition,
      setScrollPosition,
    }),
    [
      searchQuery,
      setSearchQuery,
      debouncedSearchQuery,
      resetSearchQuery,
      filters,
      setFilters,
      queryFilters,
      resetFilters,
      opportunities,
      total,
      hasMore,
      isFetchingNextPage,
      fetchNextPage,
      isInitialLoading,
      isConnectedToSF,
      scrollPosition,
      setScrollPosition,
    ]
  )

  return (
    <OpportunitiesContext.Provider value={value}>
      {children}
    </OpportunitiesContext.Provider>
  )
}

export const useOpportunitiesContext = (): OpportunitiesContextValue => {
  const context = useContext(OpportunitiesContext)
  if (!context) {
    throw new Error(
      "useOpportunitiesContext must be used within an OpportunitiesProvider"
    )
  }
  return context
}

export default OpportunitiesContext
