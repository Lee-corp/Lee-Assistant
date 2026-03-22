import React from "react"
import { type Reminder } from "~Shared/Api"

function formatDate(dateStr: string): string {
  const date = new Date(dateStr)
  return date.toLocaleString("en-US", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}

export function isOverdue(dateStr: string): boolean {
  const now = new Date()
  const reminderDate = new Date(dateStr)
  if (dateStr.length <= 10) {
    now.setHours(0, 0, 0, 0)
    reminderDate.setHours(0, 0, 0, 0)
    return reminderDate < now
  }
  return Math.floor(reminderDate.getTime() / 60000) < Math.floor(now.getTime() / 60000)
}

export function isDueToday(dateStr: string): boolean {
  const today = new Date()
  const reminderDate = new Date(dateStr)
  return (
    today.getFullYear() === reminderDate.getFullYear() &&
    today.getMonth() === reminderDate.getMonth() &&
    today.getDate() === reminderDate.getDate()
  )
}

function DaysChip({ dateStr }: { dateStr: string }) {
  const isPast = isOverdue(dateStr)
  
  const todayMidnight = new Date()
  todayMidnight.setHours(0, 0, 0, 0)
  const rmMidnight = new Date(dateStr)
  rmMidnight.setHours(0, 0, 0, 0)
  
  const diffDays = Math.round(
    (rmMidnight.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
  )

  if (isPast) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700">
        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
          <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
        </svg>
        {diffDays === 0 ? "passed" : `${Math.abs(diffDays)}d overdue`}
      </span>
    )
  }
  if (diffDays === 0) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-700">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse inline-block" />
        Today
      </span>
    )
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-700">
      in {diffDays}d
    </span>
  )
}

export function ReminderCard({
  reminder,
  onDismiss,
  isDismissing,
  onClick,
}: {
  reminder: Reminder
  onDismiss: (id: string) => void
  isDismissing: boolean
  onClick?: (reminder: Reminder) => void
}) {
  const overdue = isOverdue(reminder.reminderDate)
  const today = isDueToday(reminder.reminderDate)

  return (
    <div
      onClick={() => onClick && onClick(reminder)}
      className={`group relative flex flex-col gap-3 rounded-2xl border p-4 shadow-sm transition-all duration-200 hover:shadow-md ${onClick ? 'cursor-pointer' : ''} ${
        overdue
          ? "border-red-200 bg-red-50/50 hover:bg-red-50/80"
          : today
          ? "border-amber-200 bg-amber-50/50 hover:bg-amber-50/80"
          : "border-gray-100 bg-white hover:bg-gray-50"
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <div
            className={`mt-0.5 flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
              overdue
                ? "bg-red-100"
                : today
                ? "bg-amber-100"
                : "bg-indigo-100"
            }`}
          >
            <svg
              className={`w-4 h-4 ${
                overdue
                  ? "text-red-600"
                  : today
                  ? "text-amber-600"
                  : "text-indigo-600"
              }`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
              />
            </svg>
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-gray-800 text-sm leading-tight truncate">
              {reminder.title}
            </p>
            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              <span className="text-xs text-gray-500">
                {formatDate(reminder.reminderDate)}
              </span>
              <DaysChip dateStr={reminder.reminderDate} />
            </div>
          </div>
        </div>

        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onDismiss(reminder.id);
          }}
          disabled={isDismissing}
          title="Complete reminder"
          className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity duration-150 p-1.5 rounded-full text-gray-400 hover:text-green-600 hover:bg-green-50 focus:outline-none focus:ring-2 focus:ring-green-300 z-10"
        >
          {isDismissing ? (
            <div className="w-4 h-4 border-2 border-gray-300 border-t-transparent rounded-full animate-spin" />
          ) : (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          )}
        </button>
      </div>

      {/* Description */}
      {reminder.description && (
        <p className="text-xs text-gray-600 leading-relaxed pl-10">
          {reminder.description}
        </p>
      )}
    </div>
  )
}
