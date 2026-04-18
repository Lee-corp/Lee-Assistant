import { useState } from "react"

import { useDebounce } from "./useDebounce"

export interface SearchState {
  searchQuery: string | undefined
  debouncedSearchQuery: string | undefined
  setSearchQuery: (searchQuery: string | undefined) => void
  resetSearchQuery: () => void
}

export const useSearch = (): SearchState => {
  const [searchQuery, setSearchQuery] = useState<string | undefined>()
  const debouncedSearchQuery = useDebounce(searchQuery, 500)

  const resetSearchQuery = () => {
    setSearchQuery(undefined)
  }

  return {
    searchQuery,
    setSearchQuery,
    debouncedSearchQuery,
    resetSearchQuery
  }
}
