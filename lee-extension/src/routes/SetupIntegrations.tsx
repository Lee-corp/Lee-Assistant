import { useRouting } from "~Shared/Context/RoutingContext"
import { useIntegrations } from "~Shared/Hooks"
import { Icons, PopupAlert, WideButton } from "~Shared/UI"

import { IntegrationCard } from "./Settings/subComponents/IntegrationCard"

/**
 * Onboarding step shown once to new users (after connecting Salesforce).
 *
 * Lists available integrations so the user can decide what Lee may use as
 * context. Globally disabled integrations are excluded entirely (temporary
 * state), coming-soon ones are shown locked.
 */
export const SetupIntegrations = () => {
  const { navigate } = useRouting()
  const {
    integrations,
    toggleIntegration,
    isToggling,
    completeOnboarding,
    isCompletingOnboarding
  } = useIntegrations()

  const visibleIntegrations = integrations.filter(
    (integration) => integration.isAvailable || integration.comingSoon
  )

  const finish = async () => {
    try {
      await completeOnboarding()
    } catch (error) {
      // Non-fatal: the user still moves on; the step is re-offered on next login.
      console.error("Failed to complete onboarding", error)
    } finally {
      navigate("/opportunities")
    }
  }

  return (
    <div className="flex flex-col items-center h-full bg-gradient-to-br from-gray-50 to-gray-100 px-8 py-12 selection:bg-blue-200 overflow-y-auto">
      <div className="w-full max-w-md flex flex-col items-center text-center animate-in fade-in slide-in-from-bottom-8 duration-1000">
        <div className="mb-6 relative group">
          <div className="absolute inset-0 bg-blue-400/20 rounded-full blur-3xl group-hover:bg-blue-400/30 transition-all duration-700" />
          <div className="relative flex items-center justify-center w-24 h-24 rounded-full bg-white shadow-sm">
            <Icons.Sparkles className="w-12 h-12 text-brand-indigo" />
          </div>
        </div>

        <h1 className="text-xl font-bold text-slate-900 tracking-tight mb-4">
          Personalize Your Assistant
        </h1>
        <p className="text-sm font-medium text-brand-gray mb-8 max-w-[280px]">
          Choose which integrations Lee can use to enrich your conversations.
          You can change this anytime in Settings.
        </p>

        <PopupAlert
          type="info"
          size="md"
          className="text-left animate-in fade-in slide-in-from-bottom-2 duration-700 delay-300 mb-8 w-full">
          Integrations give Lee more context about your deals. Turning one off
          never deletes your data — you can turn it back on later.
        </PopupAlert>

        <div className="w-full space-y-3 mb-8 text-left animate-in fade-in slide-in-from-bottom-4 duration-700 delay-500">
          {visibleIntegrations.map((integration) => (
            <IntegrationCard
              key={integration.key}
              integration={integration}
              onToggle={toggleIntegration}
              isToggling={isToggling}
            />
          ))}
        </div>

        <div className="w-full space-y-4">
          <WideButton
            onClick={finish}
            size="lg"
            variant="primary"
            label="Continue"
            loading={isCompletingOnboarding}
          />

          <WideButton
            onClick={finish}
            size="lg"
            variant="transparent"
            label="Skip for Now"
            disabled={isCompletingOnboarding}
          />
        </div>
      </div>
    </div>
  )
}

export default SetupIntegrations
