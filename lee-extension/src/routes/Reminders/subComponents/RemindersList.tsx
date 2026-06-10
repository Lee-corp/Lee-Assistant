import React from "react"
import { ReminderCard } from "~Shared/UI"
import { type Reminder } from "~Shared/Api/reminders.api"

interface RemindersListProps {
  reminders: Reminder[]
  isLoading: boolean
  dismiss: (id: string) => void
  undismiss: (id: string) => void
  dismissingIds: Set<string>
  onReminderClick?: (reminder: Reminder) => void
}

export const RemindersList: React.FC<RemindersListProps> = ({
  reminders,
  isLoading,
  dismiss,
  undismiss,
  dismissingIds,
  onReminderClick
}) => {
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-4">
        <div className="w-8 h-8 border-3 border-gray-200 border-t-brand-indigo rounded-full animate-spin" />
        <span className="text-xs font-bold uppercase tracking-widest text-brand-gray/40">Loading reminders...</span>
      </div>
    )
  }

  if (reminders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-20 text-center">
        <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
          <svg className="w-8 h-8 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
        </div>
        <h3 className="text-sm font-bold text-gray-800 uppercase tracking-tight mb-1">All caught up!</h3>
        <p className="text-xs text-brand-gray/50">You have no active reminders at the moment.</p>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto px-6 pb-6 no-scrollbar">
      <div className="max-w-2xl flex flex-col gap-3">
        {reminders.map((reminder) => (
          <ReminderCard
            key={reminder.id}
            reminder={reminder}
            onDismiss={dismiss}
            onUndismiss={undismiss}
            isDismissing={dismissingIds.has(reminder.id)}
            variant="normal"
            onClick={onReminderClick}
          />
        ))}
      </div>
    </div>
  )
}
