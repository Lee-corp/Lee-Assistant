import { useState, useEffect } from "react"
import { type Reminder } from "~Shared/Api"
import { useRouting } from "~Shared/Context/RoutingContext"
import { useReminders } from "~Shared/Hooks"
import { ReminderCard, isOverdue, isDueToday } from "~Shared/UI"



export const Alerts = () => {
  const { navigate } = useRouting()
  const [notificationPermission, setNotificationPermission] = useState<string>('granted')
  const { reminders, isLoading, isError, refetch, dismiss, dismissingIds } = useReminders()

  const handleReminderClick = (reminder: Reminder) => {
    if (reminder.opportunity) {
      navigate('/chat', { state: { opportunity: reminder.opportunity } })
    }
  }

  useEffect(() => {
    if (typeof Notification !== 'undefined') {
      setNotificationPermission(Notification.permission)
    }
  }, [])

  const requestNotificationPermission = async () => {
    if (typeof Notification !== 'undefined') {
      try {
        const permission = await Notification.requestPermission()
        setNotificationPermission(permission)
      } catch (error) {
        console.error("Failed to request notification permission:", error)
      }
    }
  }

  const overdueReminders = reminders.filter((r) => isOverdue(r.reminderDate))
  const todayReminders = reminders.filter(
    (r) => !isOverdue(r.reminderDate) && isDueToday(r.reminderDate)
  )
  const upcomingReminders = reminders.filter(
    (r) => !isOverdue(r.reminderDate) && !isDueToday(r.reminderDate)
  )

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 overflow-y-auto">
      {/* Permission Banner */}
      {notificationPermission !== 'granted' && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 flex flex-col gap-2 shadow-sm flex-shrink-0">
          <div className="flex items-start gap-2">
            <svg className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 18.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
            <p className="text-sm font-medium text-amber-800 leading-snug">
              Notifications are {notificationPermission === 'denied' ? 'denied' : 'disabled'}. Please give permission in order to receive reminders.
            </p>
          </div>
          <button
            onClick={requestNotificationPermission}
            className="self-end px-3 py-1.5 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors"
          >
            Enable Notifications
          </button>
        </div>
      )}

      {/* Header */}
      <div className="bg-white/80 backdrop-blur-sm border-b border-gray-200/50 px-6 py-4 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/opportunities")}
              className="p-2 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-gray-300"
              title="Back"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div>
              <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                <svg className="w-6 h-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                Alerts
              </h1>
              <p className="text-sm text-gray-500">
                {isLoading
                  ? "Loading reminders..."
                  : `${reminders.length} active reminder${reminders.length !== 1 ? "s" : ""}`}
              </p>
            </div>
          </div>

          <button
            onClick={() => refetch()}
            disabled={isLoading}
            title="Refresh"
            className="p-2 rounded-full text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-indigo-300"
          >
            <svg
              className={`w-5 h-5 ${isLoading ? "animate-spin" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {isError && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-center gap-3">
            <svg className="w-5 h-5 text-red-500 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            <p className="text-sm text-red-700">Failed to load reminders. <button className="underline font-medium" onClick={() => refetch()}>Try again</button></p>
          </div>
        )}

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm animate-pulse">
                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-full bg-gray-200" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-2/3 rounded-full bg-gray-200" />
                    <div className="h-3 w-1/3 rounded-full bg-gray-100" />
                  </div>
                </div>
                <div className="mt-3 ml-11 h-3 w-3/4 rounded-full bg-gray-100" />
              </div>
            ))}
          </div>
        ) : reminders.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mb-4">
              <svg className="w-8 h-8 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-gray-700 mb-1">All clear!</h3>
            <p className="text-sm text-gray-500 max-w-xs">
              No active reminders. Reminders are created automatically when Lee suggests a follow-up date during a chat.
            </p>
          </div>
        ) : (
          <>
            {/* Overdue */}
            {overdueReminders.length > 0 && (
              <section>
                <h2 className="text-xs font-semibold text-red-600 uppercase tracking-wider mb-2 px-1">
                  Overdue
                </h2>
                <div className="space-y-2">
                  {overdueReminders.map((r) => (
                    <ReminderCard
                      key={r.id}
                      reminder={r}
                      onDismiss={dismiss}
                      isDismissing={dismissingIds.has(r.id)}
                      onClick={handleReminderClick}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Today */}
            {todayReminders.length > 0 && (
              <section>
                <h2 className="text-xs font-semibold text-amber-600 uppercase tracking-wider mb-2 px-1">
                  Today
                </h2>
                <div className="space-y-2">
                  {todayReminders.map((r) => (
                    <ReminderCard
                      key={r.id}
                      reminder={r}
                      onDismiss={dismiss}
                      isDismissing={dismissingIds.has(r.id)}
                      onClick={handleReminderClick}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Upcoming */}
            {upcomingReminders.length > 0 && (
              <section>
                <h2 className="text-xs font-semibold text-indigo-600 uppercase tracking-wider mb-2 px-1">
                  Upcoming
                </h2>
                <div className="space-y-2">
                  {upcomingReminders.map((r) => (
                    <ReminderCard
                      key={r.id}
                      reminder={r}
                      onDismiss={dismiss}
                      isDismissing={dismissingIds.has(r.id)}
                      onClick={handleReminderClick}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  )
}
