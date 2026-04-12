import React from "react"
import { useReminders } from "~Shared/Hooks/useReminders"
import { useRouting } from "~Shared/Context"
import { RemindersHeader, RemindersList } from "./subComponents"
import { type Reminder } from "~Shared/Api/reminders.api"

export const Reminders = () => {
  const { reminders, isLoading, dismiss, dismissingIds } = useReminders()
  const { navigate } = useRouting()

  const activeReminders = reminders.filter(r => !r.isDismissed)

  const handleReminderClick = (reminder: Reminder) => {
    if (reminder.opportunity) {
      navigate("/chat", { state: { opportunity: reminder.opportunity } })
    }
  }

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 font-sans">
      <div className="bg-white/80 backdrop-blur-sm border-b border-gray-200/50 px-6 py-4 relative z-30">
        <RemindersHeader
          total={activeReminders.length}
          isLoading={isLoading}
        />
      </div>

      <div className="flex-1 overflow-hidden flex flex-col pt-6">
        <RemindersList
          reminders={activeReminders}
          isLoading={isLoading}
          dismiss={dismiss}
          dismissingIds={dismissingIds}
          onReminderClick={handleReminderClick}
        />
      </div>
    </div>
  )
}
