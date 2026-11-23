import { useWeeklyDigest } from "~Shared/Hooks"
import { Button, Icons, Tag } from "~Shared/UI"

const formatHour = (hour: number) => `${String(hour).padStart(2, "0")}:00`

const formatLastSent = (iso: string | null) => {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  })
}

/**
 * Standalone Settings card for toggling the weekly task summary email
 * (past week completed tasks + upcoming week tasks).
 */
export const WeeklyDigestCard = () => {
  const {
    settings,
    isLoading,
    isError,
    toggle,
    isToggling,
    sendNow,
    isSending,
    sendFeedback,
    sendError
  } = useWeeklyDigest()

  if (isLoading) {
    return (
      <div className="p-4 rounded-2xl border border-gray-200/60 bg-white/60 backdrop-blur-md shadow-sm flex items-center gap-3">
        <Icons.Spinner className="w-5 h-5 animate-spin text-brand-gray" />
        <span className="text-xs text-brand-gray font-medium">
          Loading email notification preferences...
        </span>
      </div>
    )
  }

  if (isError || !settings) {
    return (
      <div className="p-4 rounded-2xl border border-brand-rose/20 bg-brand-rose/5">
        <p className="text-xs text-brand-rose font-medium">
          Could not load weekly email reminder settings. Please try again later.
        </p>
      </div>
    )
  }

  const lastSentLabel = formatLastSent(settings.lastSentAt)
  const scheduleLabel = `Every ${settings.scheduleDay} at ${formatHour(settings.scheduleHour)} (${settings.scheduleTimezone})`
  const remainingManualSends = Math.max(
    0,
    settings.manualSendsLimit - settings.manualSendsUsed
  )
  const quotaReached = remainingManualSends === 0

  return (
    <div className="p-4 rounded-2xl border border-gray-200/60 bg-white/60 backdrop-blur-md shadow-sm transition-all duration-300">
      <div className="flex items-start gap-4">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border ${
            settings.enabled
              ? "bg-brand-indigo/5 border-brand-indigo/15 text-brand-indigo"
              : "bg-gray-50 border-gray-200/60 text-brand-gray/60"
          }`}>
          <Icons.Email className="w-5 h-5" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-bold text-slate-800">
              Weekly Task Summary Email
            </h3>
            {settings.enabled && <Tag variant="success">Active</Tag>}
          </div>

          <p className="text-xs text-brand-gray font-medium leading-relaxed mt-1">
            Receive a weekly recap of tasks completed in the past 7 days and
            upcoming tasks for the next 7 days
            {settings.recipientEmail ? ` at ${settings.recipientEmail}` : ""}.
          </p>

          <p className="text-[11px] text-brand-gray/70 font-medium mt-1.5">
            Schedule: {scheduleLabel}
            {lastSentLabel ? ` • Last sent ${lastSentLabel}` : ""}
          </p>
        </div>

        <div className="flex items-center h-10 flex-shrink-0">
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              className="peer sr-only"
              checked={settings.enabled}
              disabled={isToggling}
              onChange={(e) => toggle(e.target.checked)}
              aria-label="Toggle Weekly Task Summary Email"
            />
            <div className="w-9 h-5 bg-gray-200 peer-checked:bg-brand-indigo rounded-full transition-colors duration-200 peer-disabled:opacity-60 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-indigo/20" />
            <div className="absolute left-0.5 top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200 peer-checked:translate-x-4 pointer-events-none" />
          </label>
        </div>
      </div>

      {settings.enabled && (
        <div className="mt-3 pt-3 border-t border-gray-200/50 flex items-center justify-between gap-3 flex-wrap">
          <span className="text-[11px] text-brand-gray/80 font-medium">
            {quotaReached
              ? `Weekly manual send limit reached (${settings.manualSendsUsed}/${settings.manualSendsLimit}).`
              : `Want to preview your recap now? (${remainingManualSends}/${settings.manualSendsLimit} left this week)`}
          </span>
          <Button
            variant="outlined-secondary"
            size="sm"
            onClick={sendNow}
            disabled={isSending || isToggling || quotaReached}>
            {isSending
              ? "Sending…"
              : quotaReached
                ? "Limit reached"
                : "Send now"}
          </Button>
        </div>
      )}

      {sendFeedback && (
        <p className="text-xs text-brand-emerald font-medium mt-3">
          {sendFeedback}
        </p>
      )}

      {sendError && (
        <p className="text-xs text-brand-rose font-medium mt-3">{sendError}</p>
      )}
    </div>
  )
}
