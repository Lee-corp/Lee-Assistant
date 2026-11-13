import React, { createContext, useCallback, useContext, useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { dismissReminder, undismissReminder, getReminders, type Reminder } from "~Shared/Api/reminders.api"
import { useAuthContext } from "./AuthContext"
import { useRemindersFilterContext } from "./RemindersFilterContext"

interface RemindersContextValue {
  reminders: Reminder[]
  isLoading: boolean
  isError: boolean
  dismiss: (id: string) => void
  undismiss: (id: string) => void
  dismissingIds: Set<string>
  refetch: () => void
}

const RemindersContext = createContext<RemindersContextValue | undefined>(undefined)

export const RemindersProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient()
  const { isAuthenticated } = useAuthContext()
  const [dismissingIds, setDismissingIds] = useState<Set<string>>(new Set())
  const { sortBy } = useRemindersFilterContext()

  const syncReminderAlarms = () => {
    chrome.runtime.sendMessage({ type: "SYNC_REMINDERS" }).catch(() => {})
  }

  const { data: reminders = [], isLoading, error, refetch } = useQuery({
    queryKey: ["reminders", sortBy],
    queryFn: () => getReminders(sortBy),
    enabled: isAuthenticated,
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
      syncReminderAlarms()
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
      syncReminderAlarms()
    },
    onError: (_, id) => {
      setDismissingIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    },
  })

  const value = useMemo<RemindersContextValue>(
    () => ({
      reminders: reminders as Reminder[],
      isLoading,
      isError: !!error,
      refetch,
      dismiss,
      undismiss,
      dismissingIds,
    }),
    [reminders, isLoading, error, refetch, dismiss, undismiss, dismissingIds],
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
