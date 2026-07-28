import { useState } from 'react';
import { type Reminder } from '~Shared/Api/reminders.api';
import { ReminderCard } from '~Shared/UI/ReminderCard';
import { Icons } from '~Shared/UI';

interface ReminderSectionProps {
  reminders: Reminder[];
  onDismiss: (id: string) => void;
  onUndismiss: (id: string) => void;
  dismissingIds: Set<string>;
}

export const ReminderSection = ({
  reminders,
  onDismiss,
  onUndismiss,
  dismissingIds,
}: ReminderSectionProps) => {
  const [isExpanded, setIsExpanded] = useState(false);

  if (reminders.length === 0) return null;

  const hasMore = reminders.length > 3;
  const displayedReminders = isExpanded ? reminders : reminders.slice(0, 3);

  return (
    <div className="space-y-3 mb-6 animate-in fade-in slide-in-from-top-1 duration-400 delay-100">
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-1.5">
          <div className="w-6 h-6 rounded-full bg-brand-indigo/10 flex items-center justify-center border border-brand-indigo/20">
            <Icons.CircleCheck className="w-3 h-3 text-brand-indigo" />
          </div>
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-brand-gray">
            Active Todos
          </h3>
          <p className="flex items-center justify-center text-[9px] font-bold text-brand-indigo min-w-[1rem]">
            {reminders.length}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        {displayedReminders.map((reminder) => (
          <ReminderCard
            key={reminder.id}
            reminder={reminder}
            onDismiss={onDismiss}
            onUndismiss={onUndismiss}
            isDismissing={dismissingIds.has(reminder.id)}
          />
        ))}
      </div>

      {hasMore && (
        <div className="pt-1 flex justify-center">
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="text-[9px] font-bold uppercase tracking-[0.1em] text-brand-indigo/60 hover:text-brand-indigo transition-all flex items-center gap-1 py-1 px-3 rounded-full hover:bg-brand-indigo/5"
          >
            {isExpanded ? (
              <>Show less <Icons.ChevronLeft className="w-2 h-2 rotate-90" /></>
            ) : (
              <>Show more ({reminders.length - 3} more) <Icons.ChevronLeft className="w-2 h-2 -rotate-90" /></>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
