import { type Reminder } from "~Shared/Api/reminders.api";
import { Icons } from "~Shared/UI";

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function isOverdue(dateStr: string): boolean {
  const now = new Date();
  const reminderDate = new Date(dateStr);
  if (dateStr.length <= 10) {
    now.setHours(0, 0, 0, 0);
    reminderDate.setHours(0, 0, 0, 0);
    return reminderDate < now;
  }
  return Math.floor(reminderDate.getTime() / 60000) < Math.floor(now.getTime() / 60000);
}

export function isDueToday(dateStr: string): boolean {
  const today = new Date();
  const reminderDate = new Date(dateStr);
  return (
    today.getFullYear() === reminderDate.getFullYear() &&
    today.getMonth() === reminderDate.getMonth() &&
    today.getDate() === reminderDate.getDate()
  );
}

function StatusChip({ dateStr }: { dateStr: string }) {
  const isPast = isOverdue(dateStr);
  const isToday = isDueToday(dateStr);

  const todayMidnight = new Date();
  todayMidnight.setHours(0, 0, 0, 0);
  const rmMidnight = new Date(dateStr);
  rmMidnight.setHours(0, 0, 0, 0);

  const diffDays = Math.round(
    (rmMidnight.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (isPast) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-rose/10 text-brand-rose border border-brand-rose/20">
        <svg className="w-2.5 h-2.5" fill="currentColor" viewBox="0 0 20 20">
          <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
        </svg>
        {diffDays === 0 ? "Expired" : `${Math.abs(diffDays)}d overdue`}
      </span>
    );
  }

  if (isToday) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-indigo/10 text-brand-indigo border border-brand-indigo/20">
        <span className="w-1.5 h-1.5 rounded-full bg-brand-indigo animate-pulse" />
        Today
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-gray-light text-brand-gray border border-gray-100">
      in {diffDays}d
    </span>
  );
}

export function ReminderCard({
  reminder,
  onDismiss,
  onUndismiss,
  isDismissing,
  onClick,
  variant = "compact",
}: {
  reminder: Reminder;
  onDismiss: (id: string) => void;
  onUndismiss?: (id: string) => void;
  isDismissing: boolean;
  onClick?: (reminder: Reminder) => void;
  variant?: "compact" | "normal";
}) {
  const overdue = isOverdue(reminder.reminderDate);
  const today = isDueToday(reminder.reminderDate);
  const dismissed = reminder.isDismissed;

  const isNormal = variant === "normal";

  const cardBaseClass = `relative flex flex-col transition-all duration-300 w-full group ${isNormal ? 'gap-3 rounded-2xl p-4' : 'gap-2 rounded-xl p-2.5'}`;
  const glassClass = dismissed
    ? "bg-brand-emerald/[0.03] backdrop-blur-md border border-brand-emerald/30 shadow-sm"
    : "bg-white/40 backdrop-blur-md border border-white/50 shadow-sm hover:shadow-md hover:bg-white/60";
  const stateClass = dismissed
    ? ""
    : overdue
      ? "border-brand-rose/20 bg-brand-rose/[0.02]"
      : today
        ? "border-brand-indigo/20 bg-brand-indigo/[0.02]"
        : "";

  return (
    <div
      onClick={() => onClick && onClick(reminder)}
      className={`${cardBaseClass} ${glassClass} ${stateClass} ${onClick ? 'cursor-pointer' : 'default'}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-3 min-w-0">
          <div className={`
            flex-shrink-0 rounded-lg flex items-center justify-center transition-colors
            ${isNormal ? 'w-8 h-8' : 'w-6 h-6'}
            ${dismissed ? 'bg-brand-emerald/10 text-brand-emerald' : overdue ? 'bg-brand-rose/10 text-brand-rose' : today ? 'bg-brand-indigo/10 text-brand-indigo' : 'bg-brand-gray-light text-brand-gray'}
          `}>
            {dismissed
              ? <Icons.CircleCheckFilled className={isNormal ? 'w-4 h-4' : 'w-3 h-3'} />
              : <Icons.CircleCheck className={isNormal ? 'w-4 h-4' : 'w-3 h-3'} />
            }
          </div>
          <div className="min-w-0">
            <h4 className={`font-bold leading-tight truncate transition-colors ${isNormal ? 'text-[13px]' : 'text-[11px]'} ${dismissed ? 'text-gray-500' : 'text-gray-900 group-hover:text-brand-indigo'}`} title={reminder.title}>
              {reminder.title}
            </h4>
            <div className="flex items-center gap-2 mt-0.5">
              <span className={`${isNormal ? 'text-[10px]' : 'text-[9px]'} font-bold uppercase tracking-tighter ${dismissed ? 'text-brand-gray/40' : 'text-brand-gray'}`}>
                {formatDate(reminder.reminderDate)}
              </span>
              {!dismissed && <StatusChip dateStr={reminder.reminderDate} />}
              {dismissed && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-emerald/10 text-brand-emerald border border-brand-emerald/20">
                  Done
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (dismissed && onUndismiss) {
              onUndismiss(reminder.id);
            } else {
              onDismiss(reminder.id);
            }
          }}
          disabled={isDismissing}
          className={`
            p-1.5 rounded-full transition-all duration-200
            ${dismissed ? 'bg-brand-emerald/20 text-brand-emerald' : isDismissing ? 'opacity-50 cursor-not-allowed' : 'opacity-40 group-hover:opacity-100 hover:bg-brand-emerald/10 hover:text-brand-emerald text-gray-400'}
          `}
          title={dismissed ? "Mark active" : "Complete reminder"}
        >
          {isDismissing ? (
            <div className={`${isNormal ? 'w-4 h-4' : 'w-3 h-3'} border-2 border-brand-gray-light border-t-brand-indigo rounded-full animate-spin`} />
          ) : (
            <Icons.Check className={`${isNormal ? 'w-4 h-4' : 'w-3 h-3'} ${dismissed ? 'opacity-100' : ''}`} />
          )}
        </button>
      </div>

      {/* Description */}
      {reminder.description && (
        <div className={isNormal ? 'pl-11' : 'pl-8'}>
          <p className={`${isNormal ? 'text-[12px]' : 'text-[10px]'} ${dismissed ? 'text-gray-400' : 'text-gray-600'} leading-tight line-clamp-2 italic`}>
            "{reminder.description}"
          </p>
        </div>
      )}

      {/* Opportunity Info (Normal variant only) */}
      {isNormal && reminder.opportunity && (
        <div className="pl-11 pt-1 flex items-center gap-2 mt-auto">
          <div className={`flex items-center gap-1.5 px-2 py-1 rounded-md border ${dismissed ? 'bg-brand-emerald/[0.03] text-brand-gray/50 border-brand-emerald/20' : 'bg-gray-100/50 text-brand-gray border-gray-200/50'}`}>
            <Icons.WidgetManager className={`w-3 h-3 ${dismissed ? 'opacity-30' : 'opacity-50'}`} />
            <span className="text-[10px] font-bold uppercase tracking-tight truncate max-w-[150px]">
              {reminder.opportunity.name}
            </span>
          </div>
          <div className="flex items-center gap-1 text-brand-indigo opacity-0 group-hover:opacity-100 transition-opacity ml-auto">
            <span className="text-[10px] font-bold uppercase tracking-tight">Open Chat</span>
            <Icons.ChevronRight className="w-3 h-3" />
          </div>
        </div>
      )}

      {/* Glassy edge highlight */}
      <div className="absolute inset-0 rounded-2xl border border-white/20 pointer-events-none" />
    </div>
  );
}
