import { useAuthContext } from "~Shared/Context"
import { useRouting } from "~Shared/Context/RoutingContext"
import { Icons, WideButton } from "~Shared/UI"

export const ConnectToSF = () => {
  const { navigate } = useRouting()
  const { token } = useAuthContext()

  const handleConnectToSalesforce = async () => {
    if (!token) {
      throw "Not connected"
    }
    navigate("/connecting")
  }

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 overflow-y-auto overflow-x-hidden selection:bg-blue-100">
      <div className="flex-none pt-8 px-6">
        {/* Branding Header */}
        <div className="w-full mb-8 flex items-center justify-center animate-in fade-in slide-in-from-top-2 duration-700">
          <div className="relative">
            <Icons.Lee className="w-12 h-12 rounded-full shadow-lg ring-4 ring-white" />
            <div className="absolute -top-1 -right-1 w-4 h-4 bg-blue-500 rounded-full border-2 border-white shadow-sm animate-pulse" />
          </div>
          <span className="ml-4 text-3xl font-extrabold text-slate-900 tracking-tight">Lee</span>
        </div>
      </div>

      <div className="flex-initial flex items-center justify-center px-6 pb-12">
        <div className="w-full max-w-sm bg-white rounded-[2.5rem] shadow-2xl p-8 mb-auto animate-in fade-in slide-in-from-bottom-6 duration-700 delay-150">
          <div className="text-center">
            {/* Salesforce Logo Section with Gradient Ring */}
            <div className="mb-8">
              <div className="w-24 h-24 mx-auto mb-4 bg-gradient-to-tr from-blue-50 to-white p-0.5 rounded-[2rem] shadow-xl shadow-blue-100/40 border border-blue-50">
                <div className="w-full h-full bg-white rounded-[1.9rem] flex items-center justify-center">
                  <Icons.Salesforce className="w-14 h-14" />
                </div>
              </div>
            </div>

            <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight mb-3">
              Connect to Salesforce
            </h2>
            <p className="text-sm font-medium text-brand-gray mb-10 leading-relaxed max-w-[280px] mx-auto text-pretty">
              Access your opportunities instantly and start intelligent conversations powered by AI.
            </p>

            {/* Feature Highlights with Premium Indicator Dots */}
            <div className="mb-10 space-y-6 text-left px-2">
              <div className="flex items-start space-x-4 group animate-in fade-in slide-in-from-left-4 duration-500 delay-300">
                <div className="mt-1 w-2.5 h-2.5 bg-blue-500 rounded-full ring-4 ring-blue-50 transition-all group-hover:ring-blue-100/50" />
                <div className="flex-1">
                  <p className="text-sm font-bold text-slate-800 tracking-tight leading-tight">
                    Instant Opportunity Sync
                  </p>
                  <p className="text-micro font-bold uppercase tracking-wider text-brand-gray mt-0.5">Real-time Salesforce integration</p>
                </div>
              </div>
              
              <div className="flex items-start space-x-4 group animate-in fade-in slide-in-from-left-4 duration-500 delay-500">
                <div className="mt-1 w-2.5 h-2.5 bg-blue-500 rounded-full ring-4 ring-blue-50 transition-all group-hover:ring-blue-100/50" />
                <div className="flex-1">
                  <p className="text-sm font-bold text-slate-800 tracking-tight leading-tight">
                    AI-Powered Insights
                  </p>
                  <p className="text-micro font-bold uppercase tracking-wider text-brand-gray mt-0.5">Smart conversation summaries</p>
                </div>
              </div>

              <div className="flex items-start space-x-4 group animate-in fade-in slide-in-from-left-4 duration-500 delay-700">
                <div className="mt-1 w-2.5 h-2.5 bg-blue-500 rounded-full ring-4 ring-blue-50 transition-all group-hover:ring-blue-100/50" />
                <div className="flex-1">
                  <p className="text-sm font-bold text-slate-800 tracking-tight leading-tight">
                    Zero Setup Required
                  </p>
                  <p className="text-micro font-bold uppercase tracking-wider text-brand-gray mt-0.5">Start managing deals in seconds</p>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-[900ms]">
              <WideButton
                onClick={handleConnectToSalesforce}
                variant="salesforce"
                label="Connect your Account"
                icon={<Icons.Salesforce className="w-4 h-4 fill-white" />}
              />

              <div className="flex items-center space-x-4 py-2 opacity-50">
                <div className="flex-1 border-t border-gray-100" />
                <span className="text-micro font-bold uppercase tracking-widest text-brand-gray">or</span>
                <div className="flex-1 border-t border-gray-100" />
              </div>

              <WideButton
                onClick={() => navigate("/opportunities")}
                variant="outlined-secondary"
                label="Skip for Now"
              />
            </div>

            <p className="text-[10px] font-bold uppercase tracking-widest text-brand-gray/50 text-center mt-8">
              Securely connected via OAuth 2.0
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
