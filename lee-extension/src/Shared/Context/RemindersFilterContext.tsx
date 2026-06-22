import React, { createContext, useCallback, useContext, useState } from "react"

export type ReminderSortField = "date" | "value" | "probability"

interface RemindersFilterContextValue {
  sortBy: ReminderSortField[]
  toggleSort: (field: ReminderSortField) => void
  hideCompleted: boolean
  toggleHideCompleted: () => void
}

const RemindersFilterContext = createContext<RemindersFilterContextValue | undefined>(undefined)

const SORT_ORDER: ReminderSortField[] = ["date", "value", "probability"]

export const RemindersFilterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sortBy, setSortBy] = useState<ReminderSortField[]>([])
  const [hideCompleted, setHideCompleted] = useState(false)

  const toggleHideCompleted = useCallback(() => {
    setHideCompleted((prev) => !prev)
  }, [])

  const toggleSort = useCallback((field: ReminderSortField) => {
    setSortBy((prev) => {
      if (prev.includes(field)) {
        return prev.filter((f) => f !== field)
      }
      return SORT_ORDER.filter((f) => prev.includes(f) || f === field)
    })
  }, [])

  const value: RemindersFilterContextValue = {
    sortBy,
    toggleSort,
    hideCompleted,
    toggleHideCompleted,
  }

  return (
    <RemindersFilterContext.Provider value={value}>
      {children}
    </RemindersFilterContext.Provider>
  )
}

export const useRemindersFilterContext = (): RemindersFilterContextValue => {
  const context = useContext(RemindersFilterContext)
  if (!context) {
    throw new Error("useRemindersFilterContext must be used within a RemindersFilterProvider")
  }
  return context
}
