import { useMemo } from "react"
import { useFiltersContext } from "~Shared/Context"
import {
  filterLabels,
  type AllFilters,
  type AppliedFilters,
  type OpportunityQuery
} from "~Shared/Api"

/**
 * Custom hook to manage the transformation of normalized filter state
 * into the OpportunityQuery format required by the API.
 */
export const useOpportunitiesFilter = () => {
  const { filters, setFilters, resetFilters } = useFiltersContext()

  const queryFilters: Omit<OpportunityQuery, "search"> = useMemo(
    () => ({
      filters: (Object.keys(filterLabels) as AllFilters[])
        .filter((key) => !["all", "open", "closed", "won"].includes(key))
        .reduce(
          (acc, key) => ({
            ...acc,
            [key]: filters.status === key
          }),
          {} as AppliedFilters
        ),
      sort: filters.sort,
      source: filters.source
    }),
    [filters]
  )

  return {
    filters,
    setFilters,
    resetFilters,
    queryFilters
  }
}
