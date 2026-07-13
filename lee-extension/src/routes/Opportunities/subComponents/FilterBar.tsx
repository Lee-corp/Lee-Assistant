import { useState, useEffect, useRef } from "react"

import { sourceLabels, type OpportunitySource } from "~Shared/Api"
import { useOpportunitiesContext } from "~Shared/Context"
import { useUserPreferences } from "~Shared/Hooks"

import {
  Button,
  Icons,
  DropDown
} from "~Shared/UI"

const DISPLAY_STATUS_LABELS: Record<string, string> = {
  all: "All Opportunities",
  discussed: "Worked with Lee",
  // modjoSynced: "Modjo Synced",
  // modjoCallsAvailable: "Modjo Calls Available"
}

const statusOptions = Object.entries(DISPLAY_STATUS_LABELS)
  .map(([value, label]) => ({
    value,
    label
  }))

const sourceOptions = (Object.entries(sourceLabels) as [OpportunitySource, string][]).map(([value, label]) => ({
  value,
  label: value === "all" ? "All Sources" : label
}))

const sortOptions = [
  { value: "closeDate", label: "Close Date" },
  { value: "creationDate", label: "Created Date" },
  { value: "amount", label: "Amount" },
  { value: "probability", label: "Probability" },
  { value: "name", label: "Name" },
  { value: "stage", label: "Stage" }
]

export const FilterBar = () => {
  const { filters, setFilters, isInitialLoading, resetFilters } = useOpportunitiesContext()
  const { isFiltersDisplayed, hideFilters, showFilters } = useUserPreferences()
  const [isSortVisible, setIsSortVisible] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        isFiltersDisplayed &&
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        hideFilters()
      }
    }

    document.addEventListener("mousedown", handleClickOutside)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
    }
  }, [isFiltersDisplayed, hideFilters])

  const handleToggleFilters = () =>
    isFiltersDisplayed ? hideFilters() : showFilters()

  const hasActiveFilters = filters.status !== "all" || filters.source !== "all"

  return (
    <div className="relative" ref={containerRef}>
      <Button
        variant={isFiltersDisplayed ? "primary" : "secondary"}
        onClick={handleToggleFilters}
        disabled={isInitialLoading}
        responsiveLabel
        icon={
          <div className="relative flex items-center">
            {isFiltersDisplayed ? (
              <Icons.Clear className="w-3.5 h-3.5" />
            ) : (
              <Icons.Filters className="w-4 h-4" />
            )}
            {hasActiveFilters && (
              <span className="absolute -top-1 -right-1 sm:hidden flex h-2 w-2">
                <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-rose border border-white shadow-sm"></span>
              </span>
            )}
          </div>
        }
        label={isFiltersDisplayed ? "Close" : "Filters"}
        title={isFiltersDisplayed ? "Close" : "Filters"}
      >
        {hasActiveFilters && (
          <span className="hidden sm:flex items-center ml-1.5 h-2 w-2 flex-shrink-0 animate-in fade-in zoom-in duration-300">
            <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-rose border border-white shadow-sm"></span>
          </span>
        )}
      </Button>

      {/* Full-width Filter Panel Overlay */}
      {isFiltersDisplayed && (
        <div className="absolute top-[calc(100%+12px)] right-0 z-50 w-[calc(100vw-48px)] sm:w-[450px] p-6 bg-white border border-gray-100 shadow-xl rounded-2xl animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="max-w-5xl mx-auto space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
              {/* Status Section */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-1.5 text-gray-400">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className="text-micro font-bold uppercase tracking-wider">Status</span>
                </div>
                <DropDown
                  options={statusOptions}
                  value={filters.status}
                  onChange={(val) => setFilters({ status: val as any })}
                  disabled={isInitialLoading}
                />
              </div>

              {/* Source Section */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-1.5 text-gray-400">
                  <Icons.Database className="w-3.5 h-3.5" />
                  <span className="text-micro font-bold uppercase tracking-wider">Source</span>
                </div>
                <DropDown
                  options={sourceOptions}
                  value={filters.source}
                  onChange={(val) => setFilters({ source: val as any })}
                  disabled={isInitialLoading}
                />
              </div>
            </div>

            {/* Sort Section */}
            {isSortVisible && (
              <div className="flex items-center gap-6 pt-6 border-t border-gray-50 animate-in fade-in slide-in-from-top-1">
                <div className="flex items-center gap-1.5 min-w-[100px] text-gray-400">
                  <Icons.Sort />
                  <span className="text-micro font-bold uppercase tracking-wider">Sort by</span>
                </div>
                <div className="flex flex-1 items-center gap-3">
                  <DropDown
                    options={sortOptions}
                    value={filters.sort.sortBy}
                    onChange={(val) =>
                      setFilters({
                        sort: { ...filters.sort, sortBy: val as any }
                      })
                    }
                    className="flex-1 max-w-[200px]"
                    disabled={isInitialLoading}
                  />
                  <button
                    onClick={() =>
                      setFilters({
                        sort: {
                          ...filters.sort,
                          sortOrder: filters.sort.sortOrder === "ASC" ? "DESC" : "ASC"
                        }
                      })
                    }
                    className="h-9 w-9 flex items-center justify-center bg-gray-50 border border-transparent rounded-xl hover:bg-gray-100 transition-all duration-200 text-slate-600 active:scale-95">
                    <Icons.ChevronDown
                      className={`w-4 h-4 transition-transform duration-300 ${filters.sort.sortOrder === "ASC" ? "rotate-180 text-brand-indigo" : "text-brand-gray/40"}`}
                    />
                  </button>
                </div>
              </div>
            )}

            {/* Bottom Actions Row */}
            <div className="pt-4 border-t border-gray-100 flex justify-between items-center">
              <button
                onClick={() => setIsSortVisible(!isSortVisible)}
                className={`text-micro font-bold uppercase tracking-tight px-2 py-1 rounded transition-colors ${isSortVisible ? "text-indigo-600 bg-indigo-50" : "text-gray-400 hover:text-gray-600"
                  }`}>
                {isSortVisible ? "Hide sort" : "Sort results"}
              </button>

              {hasActiveFilters && (
                <button
                  onClick={resetFilters}
                  className="flex items-center gap-1.5 px-2 py-1 text-gray-400 hover:text-rose-500 transition-colors text-micro font-bold uppercase tracking-tight">
                  <Icons.Clear />
                  Clear all filters
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
