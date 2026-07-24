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

  const variantKey = variant;
  const dismissedKey = dismissed ? "true" : "false";
  const clickableKey = onClick ? "true" : "false";

  const checkboxClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (dismissed && onUndismiss) {
      onUndismiss(reminder.id);
    } else {
      onDismiss(reminder.id);
    }
  };

  const accentColor = dismissed
    ? "bg-brand-emerald/50"
    : overdue
      ? "bg-brand-rose/40"
      : today
        ? "bg-brand-indigo/40"
        : null;

  const s = {
    card: {
      base: "relative flex flex-col transition-all duration-300 w-full group bg-white/70 backdrop-blur-sm border border-gray-100/80 shadow-sm hover:shadow-md hover:bg-white/90 overflow-hidden",
      size: { normal: "gap-3 rounded-2xl p-4", compact: "gap-2 rounded-xl p-2.5" },
      interactive: { true: "cursor-pointer", false: "default" },
    },
    checkbox: {
      base: "flex-shrink-0 flex items-center justify-center transition-all duration-200 cursor-pointer",
      size: { normal: "w-5 h-5 rounded-md", compact: "w-4 h-4 rounded" },
      state: { true: "bg-brand-emerald border-brand-emerald text-white", false: "border-2 border-gray-300 hover:border-brand-indigo/50 bg-transparent" },
    },
    spinner: {
      size: { normal: "w-3 h-3", compact: "w-2.5 h-2.5" },
      bg: { true: "border-white/40 border-t-white", false: "border-gray-200 border-t-brand-indigo" },
      base: "border-2 rounded-full animate-spin",
    },
    checkIcon: {
      size: { normal: "w-3 h-3", compact: "w-2.5 h-2.5" },
    },
    title: {
      base: "font-bold leading-tight truncate transition-colors",
      size: { normal: "text-[13px]", compact: "text-[11px]" },
      state: { true: "text-gray-400 line-through", false: "text-gray-900 group-hover:text-brand-indigo" },
    },
    date: {
      base: "font-bold uppercase tracking-tighter",
      size: { normal: "text-[10px]", compact: "text-[9px]" },
      state: { true: "text-brand-gray/40", false: "text-brand-gray" },
    },
    description: {
      pad: { normal: "pl-8", compact: "pl-7" },
      text: {
        base: "leading-tight line-clamp-2",
        size: { normal: "text-[12px]", compact: "text-[10px]" },
        state: { true: "text-gray-400", false: "text-gray-500" },
      },
    },
    opportunity: {
      badge: {
        base: "flex items-center gap-1.5 px-2 py-1 rounded-md border",
        state: { true: "bg-brand-emerald/[0.03] text-brand-gray/50 border-brand-emerald/20", false: "bg-gray-100/50 text-brand-gray border-gray-200/50" },
      },
      iconState: { true: "opacity-30", false: "opacity-50" },
    },
  } as const;

  return (
    <div
      onClick={() => onClick && onClick(reminder)}
      className={`${s.card.base} ${s.card.size[variantKey]} ${s.card.interactive[clickableKey]}`}
    >
      {/* Header */}
      <div className="flex items-start gap-3 min-w-0">
        {/* Clickable square checkbox — toggles dismiss/undismiss */}
        <div
          onClick={checkboxClick}
          title={dismissed ? "Mark uncompleted" : "Complete todo"}
          className={`${s.checkbox.base} ${s.checkbox.size[variantKey]} ${s.checkbox.state[dismissedKey]}`}
        >
          {isDismissing ? (
            <div className={`${s.spinner.size[variantKey]} ${s.spinner.bg[dismissedKey]} ${s.spinner.base}`} />
          ) : dismissed ? (
            <Icons.Check className={s.checkIcon.size[variantKey]} />
          ) : null}
        </div>

        <div className="min-w-0 flex-1">
          <h4 className={`${s.title.base} ${s.title.size[variantKey]} ${s.title.state[dismissedKey]}`} title={reminder.title}>
            {reminder.title}
          </h4>
          <div className="flex items-center gap-2 mt-0.5">
            <span className={`${s.date.base} ${s.date.size[variantKey]} ${s.date.state[dismissedKey]}`}>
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

      {/* Description */}
      {reminder.description && (
        <div className={s.description.pad[variantKey]}>
          <p className={`${s.description.text.base} ${s.description.text.size[variantKey]} ${s.description.text.state[dismissedKey]}`}>
            {reminder.description}
          </p>
        </div>
      )}

      {/* Opportunity Info (Normal variant only) */}
      {variant === "normal" && reminder.opportunity && (
        <div className={`${s.description.pad.normal} pt-1 flex items-center gap-2 mt-auto`}>
          <div className={`${s.opportunity.badge.base} ${s.opportunity.badge.state[dismissedKey]}`}>
            <Icons.WidgetManager className={`w-3 h-3 ${s.opportunity.iconState[dismissedKey]}`} />
            <span className="text-[10px] font-bold uppercase tracking-tight truncate max-w-[150px]">
              {reminder.opportunity.name}
            </span>
          </div>
          {reminder.opportunity.amount != null && (
            <span className={`text-[10px] font-bold uppercase tracking-tight ${dismissed ? "text-brand-gray/40" : "text-brand-emerald"}`}>
              {new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(reminder.opportunity.amount)}
            </span>
          )}
          <div className="flex items-center gap-1 text-brand-indigo opacity-0 group-hover:opacity-100 transition-opacity ml-auto">
            <span className="text-[10px] font-bold uppercase tracking-tight">Open Chat</span>
            <Icons.ChevronRight className="w-3 h-3" />
          </div>
        </div>
      )}

      {/* Left accent bar — matches card corner radius */}
      {accentColor && (
        <div className={`absolute left-0 top-0 bottom-0 w-1 rounded-l-2xl pointer-events-none z-10 transition-colors ${accentColor}`} />
      )}

      {/* Glassy edge highlight */}
      <div className="absolute inset-0 rounded-2xl border border-white/20 pointer-events-none" />
    </div>
  );
}
