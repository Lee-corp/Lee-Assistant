import {
  useOpportunitiesContext,
  useRouting,
  useSync
} from "~Shared/Context"
import { Icons, WideButton } from "~Shared/UI"

export const EmptyState = () => {
  const { navigate } = useRouting()
  const { startSync } = useSync()
  const { debouncedSearchQuery, isConnectedToSF, resetSearchQuery, total } =
    useOpportunitiesContext()

  const type = debouncedSearchQuery && total === 0 ? "search" : "total"

  const handleCreateOpportunity = () => {
    navigate("/create-opportunity")
  }

  const handleConnectSalesforce = () => {
    navigate("/connect")
  }

  if (type === "search") {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center animate-in fade-in zoom-in-95 duration-500">
        <div className="mb-6 relative">
          <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center ring-8 ring-gray-50/30">
            <Icons.Search className="w-10 h-10 text-brand-gray/30" />
          </div>
        </div>

        <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight mb-2">
          No matches found
        </h3>
        <p className="text-sm font-medium text-brand-gray mb-8 leading-relaxed max-w-[280px] mx-auto text-pretty">
          We couldn't find any opportunities matching "
          <span className="font-bold text-slate-900">
            {debouncedSearchQuery}
          </span>
          ".
        </p>

        <WideButton
          onClick={resetSearchQuery}
          variant="secondary"
          label="Clear Search"
          className="max-w-[200px]"
        />
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-12 text-center animate-in fade-in zoom-in-95 duration-500">
      <div className="mb-6 relative">
        <div className="w-20 h-20 bg-indigo-50/50 rounded-full flex items-center justify-center ring-8 ring-indigo-50/20">
          <Icons.Inbox className="w-10 h-10 text-brand-indigo/40" />
        </div>
      </div>

      <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight mb-2 text-pretty">
        {isConnectedToSF
          ? "Your pipeline is quiet"
          : "Kickstart your pipeline"}
      </h3>
      <p className="text-sm font-medium text-brand-gray mb-10 leading-relaxed max-w-[300px] mx-auto text-pretty italic opacity-80">
        {isConnectedToSF
          ? "Import your deals from Salesforce or create your first opportunity manually."
          : "Connect your Salesforce account to import your existing opportunities instantly."}
      </p>

      <div className="w-full max-w-[280px] mx-auto space-y-4">
        {isConnectedToSF ? (
          <>
            <WideButton
              onClick={startSync}
              variant="salesforce"
              label="Sync Salesforce"
              icon={<Icons.Salesforce className="w-4 h-4" />}
            />
            <WideButton
              onClick={handleCreateOpportunity}
              variant="outlined-secondary"
              label="Create Manually"
            />
          </>
        ) : (
          <>
            <WideButton
              onClick={handleConnectSalesforce}
              variant="salesforce"
              label="Connect Salesforce"
              icon={<Icons.Salesforce className="w-4 h-4" />}
            />
            <WideButton
              onClick={handleCreateOpportunity}
              variant="outlined-secondary"
              label="Skip and Create Manually"
            />
          </>
        )}
      </div>
    </div>
  )
}
