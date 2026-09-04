import React from "react"
import { Button, Icons } from "~Shared/UI"
import { type ReminderSortField } from "~Shared/Context"

interface RemindersSortBarProps {
  sortBy: ReminderSortField[]
  onToggle: (field: ReminderSortField) => void
  hideCompleted: boolean
  onToggleHideCompleted: () => void
}

const SORT_OPTIONS: { key: ReminderSortField; label: string }[] = [
  { key: "date", label: "Newest" },
  { key: "value", label: "Value" },
  { key: "probability", label: "Sign Probability" },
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
        variant={hideCompleted ? "primary" : "secondary"}
        isActive={hideCompleted}
        size="sm"
        onClick={onToggleHideCompleted}
      >
        <span>Active</span>
        {hideCompleted && (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation()
              onToggleHideCompleted()
            }}
            className="ml-1.5 p-0.5 hover:bg-white/20 rounded-full transition-colors inline-flex items-center justify-center"
            title="Clear filter"
          >
            <Icons.Close className="w-3 h-3 text-white" />
          </span>
        )}
      </Button>

      <div className="w-px h-5 bg-gray-300 flex-shrink-0" />

      {SORT_OPTIONS.map(({ key, label }) => {
        const isActive = sortBy.includes(key)
        return (
          <Button
            key={key}
            variant={isActive ? "primary" : "secondary"}
            isActive={isActive}
            size="sm"
            onClick={() => onToggle(key)}
          >
            <span>{label}</span>
            <Icons.TriangleDown className={`w-3.5 h-3.5 ml-1 ${isActive ? "text-white/90" : "text-brand-gray/50"}`} />
            {isActive && (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation()
                  onToggle(key)
                }}
                className="ml-1 p-0.5 hover:bg-white/20 rounded-full transition-colors inline-flex items-center justify-center"
                title="Dismiss sort"
              >
                <Icons.Close className="w-3 h-3 text-white" />
              </span>
            )}
          </Button>
        )
      })}
    </div>
  )
}
