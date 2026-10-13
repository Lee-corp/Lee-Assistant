import React from "react"

import { getIntegrationDisplay } from "~Shared/Constants"
import { Icons, Tag } from "~Shared/UI"
import type { IntegrationInfo } from "~Shared/Types"

const INTEGRATION_ICONS: Record<string, React.ReactNode> = {
  modjo: <Icons.Modjo className="w-5 h-5" />,
  attachments: <Icons.Paperclip className="w-5 h-5" />,
  ringover: <Icons.Phone className="w-5 h-5" />,
  email: <Icons.Email className="w-5 h-5" />
}

interface IntegrationCardProps {
  integration: IntegrationInfo
  onToggle: (key: string, enabled: boolean) => void
  isToggling?: boolean
}

/**
 * One integration row: icon, label/description, status and a toggle.
 *
 * - coming soon  → locked, not toggleable
 * - unavailable  → greyed out (admin kill switch or org entitlement), not toggleable
 * - otherwise    → on/off switch bound to the user's preference
 */
export const IntegrationCard = ({
  integration,
  onToggle,
  isToggling = false
}: IntegrationCardProps) => {
  const display = getIntegrationDisplay(integration.key)
  const isLocked = integration.comingSoon || !integration.isAvailable
  const isActive = integration.isEnabled && integration.isAvailable

  return (
    <div
      className={`flex items-start gap-4 p-4 rounded-2xl border bg-white/60 backdrop-blur-md shadow-sm transition-all duration-300 ${
        isLocked ? "border-gray-200/40 opacity-70" : "border-gray-200/60"
      }`}>
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border ${
          isActive
            ? "bg-brand-indigo/5 border-brand-indigo/15 text-brand-indigo"
            : "bg-gray-50 border-gray-200/60 text-brand-gray/60"
        }`}>
        {INTEGRATION_ICONS[integration.key] ?? (
          <Icons.Sparkles className="w-5 h-5" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-slate-800">
            {display.label}
          </h3>
          {integration.comingSoon && (
            <Tag variant="secondary">Coming Soon</Tag>
          )}
          {!integration.comingSoon && !integration.isAvailable && (
            <Tag variant="warning">Unavailable</Tag>
          )}
        </div>
        <p className="text-xs text-brand-gray font-medium leading-relaxed mt-1">
          {display.description}
        </p>
      </div>

      <div className="flex items-center h-10 flex-shrink-0">
        <label
          className={`relative inline-flex items-center ${
            isLocked ? "cursor-not-allowed" : "cursor-pointer"
          }`}>
          <input
            type="checkbox"
            className="peer sr-only"
            checked={isActive}
            disabled={isLocked || isToggling}
            onChange={(e) => onToggle(integration.key, e.target.checked)}
            aria-label={`Toggle ${display.label}`}
          />
          <div className="w-9 h-5 bg-gray-200 peer-checked:bg-brand-indigo rounded-full transition-colors duration-200 peer-disabled:opacity-60 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-indigo/20" />
          <div className="absolute left-0.5 top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200 peer-checked:translate-x-4 pointer-events-none" />
        </label>
      </div>
    </div>
  )
}
