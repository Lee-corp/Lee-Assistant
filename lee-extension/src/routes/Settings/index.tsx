import { useIntegrations } from "~Shared/Hooks"
import { useRouting } from "~Shared/Context"
import { Button, Icons } from "~Shared/UI"
import { IntegrationCard } from "./subComponents/IntegrationCard"
import { GmailAccessCard } from "./subComponents/GmailAccessCard"
import { McpAccessCard } from "./subComponents/McpAccessCard"
import { WeeklyDigestCard } from "./subComponents/WeeklyDigestCard"

export const Settings = () => {
  const { dashboardNav } = useRouting()
  const { toggleDrawer } = dashboardNav

  const {
    integrations,
    isLoading,
    isError,
    toggleIntegration,
    isToggling,
    isIntegrationActive
  } = useIntegrations()

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 font-sans">
      <div className="bg-white/80 backdrop-blur-sm border-b border-gray-200/50 px-6 py-4 relative z-30">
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
            <h1 className="text-lg font-bold text-slate-800 tracking-tight leading-none mb-1">
              Settings
            </h1>
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-brand-gray/50 flex items-center">
              <span className="w-1 h-1 bg-brand-indigo rounded-full mr-2"></span>
              Manage what Lee uses to assist you
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="px-8 py-8 max-w-2xl mx-auto">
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

            <GmailAccessCard isActive={isIntegrationActive("email")} />

            <McpAccessCard isActive={isIntegrationActive("mcp")} />
          </section>

          <section className="mt-8">
            <div className="mb-4">
              <h2 className="text-[10px] font-bold uppercase tracking-widest text-brand-gray">
                Notifications
              </h2>
              <p className="text-xs text-brand-gray font-medium mt-1">
                Control automated email summaries sent by Lee.
              </p>
            </div>

            <WeeklyDigestCard />
          </section>
        </div>
      </div>
    </div>
  )
}

export default Settings
