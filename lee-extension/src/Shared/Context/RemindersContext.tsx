import React, { createContext, useCallback, useContext, useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { dismissReminder, undismissReminder, getReminders, type Reminder } from "~Shared/Api/reminders.api"

export type ReminderSortField = "date" | "value" | "probability"

interface RemindersContextValue {
  reminders: Reminder[]
  isLoading: boolean
  isError: boolean
  dismiss: (id: string) => void
  undismiss: (id: string) => void
  dismissingIds: Set<string>
  refetch: () => void
  sortBy: ReminderSortField[]
  toggleSort: (field: ReminderSortField) => void
  hideCompleted: boolean
  toggleHideCompleted: () => void
}

const RemindersContext = createContext<RemindersContextValue | undefined>(undefined)

const SORT_ORDER: ReminderSortField[] = ["date", "value", "probability"]

export const RemindersProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient()
  const [dismissingIds, setDismissingIds] = useState<Set<string>>(new Set())
  const [sortBy, setSortBy] = useState<ReminderSortField[]>([])
  const [hideCompleted, setHideCompleted] = useState(false)

  const { data: reminders = [], isLoading, error, refetch } = useQuery({
    queryKey: ["reminders", sortBy],
    queryFn: () => getReminders(sortBy),
    refetchInterval: 60000,
  })

  const { mutate: dismiss } = useMutation({
    mutationFn: dismissReminder,
    onMutate: (id) => {
      setDismissingIds((prev) => new Set(prev).add(id))
    },
    onSuccess: (_, id) => {
      setDismissingIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
      queryClient.invalidateQueries({ queryKey: ["reminders"] })
    },
    onError: (_, id) => {
      setDismissingIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    },
  })

  const { mutate: undismiss } = useMutation({
    mutationFn: undismissReminder,
    onMutate: (id) => {
      setDismissingIds((prev) => new Set(prev).add(id))
    },
    onSuccess: (_, id) => {
      setDismissingIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
      queryClient.invalidateQueries({ queryKey: ["reminders"] })
    },
    onError: (_, id) => {
      setDismissingIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    },
  })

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

  const value = useMemo<RemindersContextValue>(
    () => ({
      reminders: reminders as Reminder[],
      isLoading,
      isError: !!error,
      refetch,
      dismiss,
      undismiss,
      dismissingIds,
      sortBy,
      toggleSort,
      hideCompleted,
      toggleHideCompleted,
    }),
    [reminders, isLoading, error, refetch, dismiss, undismiss, dismissingIds, sortBy, toggleSort, hideCompleted, toggleHideCompleted],
  )

  return <RemindersContext.Provider value={value}>{children}</RemindersContext.Provider>
}

export const useRemindersContext = (): RemindersContextValue => {
  const context = useContext(RemindersContext)
  if (!context) {
    throw new Error("useRemindersContext must be used within a RemindersProvider")
  }
  return context
}
