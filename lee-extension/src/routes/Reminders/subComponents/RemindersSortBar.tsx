import React from "react"
import { type ReminderSortField } from "~Shared/Context"

interface RemindersSortBarProps {
  sortBy: ReminderSortField[]
  onToggle: (field: ReminderSortField) => void
  hideCompleted: boolean
  onToggleHideCompleted: () => void
}

const SORT_OPTIONS: { key: ReminderSortField; label: string }[] = [
  { key: "date", label: "Date" },
  { key: "value", label: "Opportunity Value" },
  { key: "probability", label: "Probability to Sign" },
]

export const RemindersSortBar: React.FC<RemindersSortBarProps> = ({
  sortBy,
  onToggle,
  hideCompleted,
  onToggleHideCompleted,
}) => {
  return (
    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
      <button
        onClick={onToggleHideCompleted}
        className={`
          flex-shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-200
          ${hideCompleted
            ? "bg-brand-rose text-white ring-2 ring-brand-rose/20"
            : "bg-brand-gray-light text-brand-gray hover:bg-gray-100"
          }
        `}
      >
        Active only
      </button>

      <div className="w-px h-5 bg-gray-300 flex-shrink-0" />

      {SORT_OPTIONS.map(({ key, label }) => {
        const isActive = sortBy.includes(key)
        return (
          <button
            key={key}
            onClick={() => onToggle(key)}
            className={`
              flex-shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-200
              ${isActive
                ? "bg-brand-indigo text-white ring-2 ring-brand-indigo/20"
                : "bg-brand-gray-light text-brand-gray hover:bg-gray-100"
              }
            `}
          >
            {label}
          </button>
        )
      })}

    </div>
  )
}
