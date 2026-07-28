import React from "react"
import { Button } from "~Shared/UI"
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
      <Button
        variant={hideCompleted ? "danger" : "secondary"}
        isActive={hideCompleted}
        size="sm"
        onClick={onToggleHideCompleted}
      >
        Active only
      </Button>

      <div className="w-px h-5 bg-gray-300 flex-shrink-0" />

      {SORT_OPTIONS.map(({ key, label }) => {
        const isActive = sortBy.includes(key)
        return (
          <Button
            key={key}
            variant="secondary"
            isActive={isActive}
            size="sm"
            onClick={() => onToggle(key)}
          >
            {label}
          </Button>
        )
      })}

    </div>
  )
}
