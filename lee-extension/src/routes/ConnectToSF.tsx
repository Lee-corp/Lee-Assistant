import { useAuthContext, useSync, useUserContext } from "~Shared/Context"
import { useRouting } from "~Shared/Context/RoutingContext"
import { Icons, WideButton, PopupAlert } from "~Shared/UI"

export const ConnectToSF = () => {
  const { navigate } = useRouting()
  const { token } = useAuthContext()
  const { resetSync } = useSync()
  const { hasCompletedOnboarding } = useUserContext()

  // Existing users are already onboarded — don't route them through the
  // integrations step again; only new users need to see it.
  const nextRoute = hasCompletedOnboarding ? "/opportunities" : "/setup-integrations"

  const handleConnectToSalesforce = async () => {
    if (!token) {
      throw "Not connected"
    }
    resetSync()
    navigate("/connecting")
  }

  return (
    <div className="flex flex-col items-center justify-center h-full bg-gradient-to-br from-gray-50 to-gray-100 px-8 py-12 selection:bg-blue-200">
      <div className="w-full max-w-sm flex flex-col items-center text-center animate-in fade-in slide-in-from-bottom-8 duration-1000">

        <div className="mb-8 relative group">
          <div className="absolute inset-0 bg-blue-400/20 rounded-full blur-3xl group-hover:bg-blue-400/30 transition-all duration-700" />
          <div className="relative flex items-center justify-center">
            <Icons.Salesforce className="w-24 h-24" />
          </div>
        </div>

        <h1 className="text-xl font-bold text-slate-900 tracking-tight mb-4">
          Connect to Salesforce
        </h1>
        <p className="text-sm font-medium text-brand-gray mb-10 max-w-[240px]">
          Synchronize your Opportunities and let Lee assist you.
        </p>

        <PopupAlert
          type="info"
          size="md"
          important
          className="text-left animate-in fade-in slide-in-from-bottom-2 duration-700 delay-300 mb-10"
        >
          Make sure your Salesforce admin installs the Lee app in settings to authorize access to your opportunities.
        </PopupAlert>

        <div className="w-full space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 delay-500">
          <WideButton
            onClick={handleConnectToSalesforce}
            size="lg"
            variant="salesforce"
            label="Connect"
          />

          <WideButton
            onClick={() => navigate(nextRoute)}
            size="lg"
            variant="transparent"
            label="Skip for Now"
          />
        </div>
      </div>
    </div>
  )
}
