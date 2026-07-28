import React from "react"
import { useRouting } from "~Shared/Context"
import { Button, Icons } from "~Shared/UI"
import { RemindersSortBar } from "./RemindersSortBar"
import { type ReminderSortField } from "~Shared/Context"

interface RemindersHeaderProps {
  total: number
  isLoading: boolean
  sortBy: ReminderSortField[]
  onSortToggle: (field: ReminderSortField) => void
  hideCompleted: boolean
  onToggleHideCompleted: () => void
}

export const RemindersHeader: React.FC<RemindersHeaderProps> = ({ total, isLoading, sortBy, onSortToggle, hideCompleted, onToggleHideCompleted }) => {
  const { dashboardNav } = useRouting()
  const { toggleDrawer } = dashboardNav

  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <div className="flex items-center space-x-3">
          <div className="big:hidden">
            <Button
              variant="secondary"
              onClick={toggleDrawer}
              expandOnHover
              icon={<Icons.Menu className="w-5 h-5" />}
              label="Menu"
              className="h-10"
              title="Open Menu"
            />
          </div>

          <div>
            <h1 className="text-lg font-bold text-slate-800 tracking-tight leading-none mb-1">Next Steps</h1>
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-brand-gray/50 flex items-center">
              <span className="w-1.5 h-1.5 bg-brand-indigo rounded-full mr-2"></span>
              {isLoading ? "Loading..." : `${total} total`}
            </p>
          </div>
        </div>
      </div>

      <RemindersSortBar sortBy={sortBy} onToggle={onSortToggle} hideCompleted={hideCompleted} onToggleHideCompleted={onToggleHideCompleted} />
    </div>
  )
}
