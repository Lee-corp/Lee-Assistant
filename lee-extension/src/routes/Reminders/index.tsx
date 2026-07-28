import React, { useMemo } from "react"
import { useRouting, useRemindersContext, useRemindersFilterContext } from "~Shared/Context"
import { RemindersHeader, RemindersList } from "./subComponents"
import { type Reminder } from "~Shared/Api/reminders.api"

export const Reminders = () => {
  const { reminders, isLoading, dismiss, undismiss, dismissingIds } = useRemindersContext()
  const { sortBy, toggleSort, hideCompleted, toggleHideCompleted } = useRemindersFilterContext()
  const { navigate } = useRouting()

  const filteredReminders = useMemo(
    () => hideCompleted ? reminders.filter((r) => !r.isDismissed) : reminders,
    [reminders, hideCompleted],
  )

  const handleReminderClick = (reminder: Reminder) => {
    if (reminder.opportunity) {
      navigate("/chat", { state: { opportunity: reminder.opportunity } })
    }
  }

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 font-sans">
      <div className="bg-white/80 backdrop-blur-sm border-b border-gray-200/50 px-6 py-4 relative z-30">
        <RemindersHeader
          total={filteredReminders.length}
          isLoading={isLoading}
          sortBy={sortBy}
          onSortToggle={toggleSort}
          hideCompleted={hideCompleted}
          onToggleHideCompleted={toggleHideCompleted}
        />
      </div>

      <div className="flex-1 overflow-hidden flex flex-col pt-6">
        <RemindersList
          reminders={filteredReminders}
          isLoading={isLoading}
          dismiss={dismiss}
          undismiss={undismiss}
          dismissingIds={dismissingIds}
          onReminderClick={handleReminderClick}
        />
      </div>
    </div>
  )
}
