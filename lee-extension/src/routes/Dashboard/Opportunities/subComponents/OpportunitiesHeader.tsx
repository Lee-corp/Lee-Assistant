import React from "react"
import {
  useDashboardContext,
  useOpportunitiesContext,
  useRouting,
  useSync
} from "~Shared/Context"
import {
  Button,
  Icons
} from "~Shared/UI"

export const OpportunitiesHeader: React.FC = () => {
  const { navigate } = useRouting()
  const { toggleDrawer } = useDashboardContext()
  const { isInitialLoading, total, isConnectedToSF } = useOpportunitiesContext()

  const {
    isSyncing: isSyncLoading,
    progress,
    startSync,
    error: isSyncError
  } = useSync()

  const handleSalesforce = () => {
    !isConnectedToSF || isSyncError
      ? handleConnect()
      : handleSync()
  }

  const handleSync = () => {
    startSync()
  }

  const handleCreateOpportunity = () => {
    navigate("/create-opportunity")
  }

  const handleConnect = () => {
    navigate("/connect")
  }

  return (
    <div className="flex justify-between items-center mb-6">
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
          <h1 className="text-lg font-bold text-slate-800 tracking-tight leading-none mb-1">Opportunities</h1>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-brand-gray/50 flex items-center">
            <span className="w-1 h-1 bg-brand-indigo rounded-full mr-2"></span>
            {isInitialLoading ? "Loading..." : `${total} total`}
          </p>
        </div>
      </div>

      <div className="flex-1 flex justify-end items-center space-x-2 sm:space-x-3 min-w-0">
        <Button
          variant="outlined-secondary"
          onClick={handleCreateOpportunity}
          disabled={isInitialLoading}
          icon={<Icons.Plus />}
          label="Create"
          expandDirection="left"
          responsiveLabel
          title="Create Opportunity"
        />

        <Button
          variant={isSyncError ? "danger" : "salesforce"}
          onClick={handleSalesforce}
          disabled={isInitialLoading || (isConnectedToSF && isSyncLoading)}
          expandOnHover
          expandDirection="left"
          responsiveLabel
          icon={<Icons.Sync className={`w-5 h-5 flex-shrink-0 ${isSyncLoading ? "animate-spin" : ""}`} />}
          hoverIcon={<Icons.Salesforce />}
          label={
            isSyncLoading
              ? `${progress > 0 ? `${progress}%` : "Syncing..."}`
              : isSyncError
                ? "Reconnect"
                : !isConnectedToSF
                  ? "Connect"
                  : "Sync"
          }
          title={
            !isConnectedToSF
              ? "Connect Salesforce"
              : isSyncError
                ? "Reconnect Salesforce"
                : "Sync"
          }
        />
      </div>
    </div>
  )
}
