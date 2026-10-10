import { useIntegrations } from "~Shared/Hooks"
import { Icons } from "~Shared/UI"
import { IntegrationCard } from "./subComponents/IntegrationCard"

export const Settings = () => {
  const {
    integrations,
    isLoading,
    isError,
    toggleIntegration,
    isToggling
  } = useIntegrations()

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="px-8 py-8 max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-9 h-9 rounded-xl bg-brand-indigo/5 border border-brand-indigo/10 flex items-center justify-center text-brand-indigo">
            <Icons.Settings className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Settings
          </h1>
        </div>
        <p className="text-sm text-brand-gray font-medium mb-8">
          Manage what Lee uses to assist you.
        </p>

        <section>
          <div className="mb-4">
            <h2 className="text-[10px] font-bold uppercase tracking-widest text-brand-gray">
              Integrations
            </h2>
            <p className="text-xs text-brand-gray font-medium mt-1">
              Integrations add context to your conversations with Lee. Turning
              one off stops Lee from using it for you — your data stays safe
              and you can turn it back on anytime.
            </p>
          </div>

          {isLoading && (
            <div className="flex flex-col items-center justify-center py-12">
              <Icons.Spinner className="w-8 h-8 animate-spin text-brand-gray mb-3" />
              <p className="text-sm text-brand-gray animate-pulse font-medium">
                Loading integrations...
              </p>
            </div>
          )}

          {isError && !isLoading && (
            <div className="p-4 rounded-2xl border border-brand-rose/20 bg-brand-rose/5">
              <p className="text-sm text-brand-rose font-medium">
                Could not load your integrations. Please try again later.
              </p>
            </div>
          )}

          {!isLoading && !isError && (
            <div className="space-y-3">
              {integrations.map((integration) => (
                <IntegrationCard
                  key={integration.key}
                  integration={integration}
                  onToggle={toggleIntegration}
                  isToggling={isToggling}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export default Settings
