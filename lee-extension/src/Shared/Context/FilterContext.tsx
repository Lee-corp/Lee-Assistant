import React, { createContext, useCallback, useContext, useState } from "react"
import {
  type AllFilters,
  type OpportunitySource,
  type Sort
} from "~Shared/Api"

export interface FilterState {
  status: AllFilters
  source: OpportunitySource
  sort: Sort
}

interface FilterContextValue {
  filters: FilterState
  setFilters: (newFilters: Partial<FilterState>) => void
  resetFilters: () => void
}

const initialFilters: FilterState = {
  status: "all",
  source: "all",
  sort: {
    sortBy: "creationDate",
    sortOrder: "DESC"
  }
}

const FilterContext = createContext<FilterContextValue | undefined>(undefined)

export const FilterProvider: React.FC<{
  children: React.ReactNode
}> = ({ children }) => {
  const [filters, setFiltersState] = useState<FilterState>(initialFilters)

  const setFilters = useCallback((newFilters: Partial<FilterState>) => {
    setFiltersState((prev) => ({
      ...prev,
      ...newFilters
    }))
  }, [])

  const resetFilters = useCallback(() => {
    setFiltersState(initialFilters)
  }, [])

  const value: FilterContextValue = {
    filters,
    setFilters,
    resetFilters
  }

  return (
    <FilterContext.Provider value={value}>{children}</FilterContext.Provider>
  )
}

export const useFiltersContext = (): FilterContextValue => {
  const context = useContext(FilterContext)
  if (!context) {
    throw new Error("useFiltersContext must be used within a FilterProvider")
  }
  return context
}

export default FilterContext
