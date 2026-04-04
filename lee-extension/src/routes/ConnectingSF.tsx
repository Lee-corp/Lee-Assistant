import type { EventSourceMessage } from "@microsoft/fetch-event-source"
import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useState } from "react"

import { BASE_URL } from "~Shared/Api"
import { useAuthContext, useSync } from "~Shared/Context"
import { useRouting } from "~Shared/Context/RoutingContext"
import { useSalesforceConnect } from "~Shared/Hooks"
import { Icons, WideButton } from "~Shared/UI"

type SyncSteps = "authorizing" | "syncing" | "readyEarly" | "finished" | "error"

export const ConnectingSF = () => {
  const { navigate, goBack } = useRouting()
  const { token } = useAuthContext()
  const {
    startSync,
    isSyncing,
    progress,
    savedRecords,
    totalRecords,
    hasFirstBatch,
    phase,
    error: syncError,
    resetSync
  } = useSync()

  const [error, setError] = useState<string | null>(null)
  const [syncStep, setSyncStep] = useState<SyncSteps>("authorizing")

  const queryClient = useQueryClient()

  const handleOnMessage = useCallback(
    (e: EventSourceMessage) => {
      if (e.event === "success") {
        setSyncStep("syncing")
        queryClient.invalidateQueries({ queryKey: ["userInfo"] })
      }
    },
    [queryClient]
  )

  const {
    connect,
    isError,
    error: ConnectionError
  } = useSalesforceConnect({ onMessage: handleOnMessage })

  const handleLaunchSFConnectingFlow = () => {
    window.open(`${BASE_URL}/auth/salesforce?auth_token=${token}`, "_blank")
    setSyncStep("authorizing")
    connect()
  }

  const handleRetry = () => {
    resetSync()
    handleLaunchSFConnectingFlow()
  }

  const handleFinished = () => {
    navigate("/opportunities")
  }

  const handleViewEarly = () => {
    navigate("/opportunities")
  }

  const handleSkipImport = () => {
    resetSync()
    navigate("/opportunities")
  }

  useEffect(() => {
    if (syncStep === "syncing" && !isSyncing) {
      startSync()
    }
  }, [syncStep, startSync, isSyncing])

  useEffect(() => {
    if (syncStep === "syncing" && hasFirstBatch && !isSyncing) {
      setSyncStep("finished")
    } else if (syncStep === "syncing" && hasFirstBatch) {
      setSyncStep("readyEarly")
    }
  }, [hasFirstBatch, isSyncing, syncStep])

  useEffect(() => {
    if (phase === "completed") {
      setSyncStep("finished")
    }
  }, [phase])

  useEffect(() => {
    if (isError || ConnectionError || syncError) {
      setSyncStep("error")
      setError(
        syncError ||
          "An error occurred during the connection process. Please try again."
      )
    }
  }, [isError, ConnectionError, syncError])

  useEffect(() => {
    if (syncStep === "authorizing") {
      handleLaunchSFConnectingFlow()
    }
  }, [])

  const getStepContent = () => {
    switch (syncStep) {
      case "authorizing":
        return {
          title: "Connecting to Salesforce",
          description:
            "Please authorize the application in the Salesforce window to continue.",
          showWarning: true,
          showLoading: true
        }
      case "syncing":
        return {
          title: "Syncing Your Data",
          description:
            totalRecords > 0
              ? `Importing opportunities... ${savedRecords} of ${totalRecords} (${progress}%)`
              : "Fetching your opportunities from Salesforce...",
          showWarning: false,
          showLoading: true,
          showProgress: true,
          showInfoBanner: true
        }
      case "readyEarly":
        return {
          title: "Ready to Explore! 🚀",
          description: `${savedRecords} opportunities imported so far. More are being synced in the background.`,
          showWarning: false,
          showLoading: true,
          showProgress: true,
          showEarlyView: true
        }
      case "finished":
        return {
          title: "All Set! 🎉",
          description: `${savedRecords} opportunities synced successfully. You can now access your opportunities.`,
          showWarning: false,
          showLoading: false,
          showSuccess: true
        }
      case "error":
        return {
          title: "Connection Failed",
          description: "Unable to connect to Salesforce. Please try again.",
          showWarning: false,
          showLoading: false,
          showError: true
        }
      default:
        return {
          title: "Processing...",
          description: "Please wait...",
          showWarning: false,
          showLoading: true
        }
    }
  }

  const stepContent = getStepContent()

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
        <div className="w-full max-w-sm bg-white rounded-[2.5rem] shadow-2xl p-10 mb-auto animate-in fade-in zoom-in-95 duration-700">
          <div className="text-center">
            {/* Salesforce Animation Context */}
            <div className="mb-8 relative">
              <div className="w-24 h-24 mx-auto bg-gradient-to-tr from-blue-50 to-white p-0.5 rounded-[2rem] shadow-xl shadow-blue-100/40 border border-blue-50 overflow-hidden">
                <div className="w-full h-full bg-white rounded-[1.9rem] flex items-center justify-center relative">
                  <Icons.Salesforce className={`w-14 h-14 ${syncStep === 'syncing' ? 'animate-bounce' : ''}`} />
                  {syncStep === 'syncing' && (
                    <div className="absolute inset-0 bg-blue-400/10 animate-pulse" />
                  )}
                </div>
              </div>
            </div>

            <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight mb-3">
              {stepContent.title}
            </h2>
            <p className="text-sm font-medium text-brand-gray mb-10 leading-relaxed text-pretty italic">
              {stepContent.description}
            </p>

            {/* Premium Progress Section */}
            {stepContent.showProgress && (
              <div className="mb-10 px-2 animate-in fade-in duration-700">
                <div className="flex items-center justify-between mb-3 px-1">
                  <span className="text-micro font-bold uppercase tracking-widest text-brand-gray">Sync Status</span>
                  <span className="text-micro font-bold uppercase tracking-widest text-blue-600">{progress}%</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden ring-4 ring-gray-50/50">
                  <div
                    className="bg-gradient-to-r from-blue-500 via-indigo-500 to-indigo-600 h-3 rounded-full transition-all duration-1000 ease-out shadow-lg shadow-blue-200/50"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Modern Banner/Alert Section */}
            {(stepContent.showWarning || stepContent.showInfoBanner || error) && (
              <div className="space-y-4 mb-10 text-left animate-in slide-in-from-bottom-2 duration-500">
                {stepContent.showWarning && (
                  <div className="p-4 bg-amber-50/50 border border-amber-100 rounded-[1.25rem] flex items-start space-x-3">
                    <div className="w-2 h-2 bg-amber-400 rounded-full mt-1.5 ring-4 ring-amber-100" />
                    <p className="text-[11px] font-bold uppercase tracking-tight text-amber-900 leading-normal">
                      Keep the extension open during authorization to ensure a successful connection.
                    </p>
                  </div>
                )}
                
                {stepContent.showInfoBanner && (
                  <div className="p-4 bg-blue-50/50 border border-blue-100 rounded-[1.25rem] flex items-start space-x-3">
                    <div className="w-2 h-2 bg-blue-400 rounded-full mt-1.5 ring-4 ring-blue-100" />
                    <p className="text-[11px] font-bold uppercase tracking-tight text-blue-900 leading-normal">
                      Larger datasets may take a few moments to synchronize completely.
                    </p>
                  </div>
                )}

                {error && (
                  <div className="p-4 bg-rose-50/50 border border-rose-100 rounded-[1.25rem] flex items-start space-x-3">
                    <div className="w-2 h-2 bg-rose-400 rounded-full mt-1.5 ring-4 ring-rose-100" />
                    <p className="text-[11px] font-bold uppercase tracking-tight text-rose-900 leading-normal">{error}</p>
                  </div>
                )}
              </div>
            )}

            {/* Standardized Loading State */}
            {stepContent.showLoading && !stepContent.showProgress && (
              <div className="flex justify-center mb-10 py-4 animate-in zoom-in duration-500">
                <div className="relative">
                  <div className="w-16 h-16 border-4 border-gray-100 rounded-full ring-8 ring-gray-50/50"></div>
                  <div className="w-16 h-16 border-4 border-brand-indigo border-t-transparent rounded-full animate-spin absolute top-0 left-0 shadow-xl"></div>
                </div>
              </div>
            )}

            {/* Action Area */}
            <div className="space-y-4 pt-2">
              {stepContent.showEarlyView && (
                <WideButton
                  onClick={handleViewEarly}
                  variant="success"
                  label="View Local Deals"
                  className="animate-bounce"
                />
              )}

              {stepContent.showSuccess && (
                <WideButton
                  onClick={handleFinished}
                  variant="primary"
                  label="Enter Dashboard"
                />
              )}

              {stepContent.showError && (
                <WideButton
                  onClick={handleRetry}
                  variant="danger"
                  label="Attempt Reconnection"
                />
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="px-8 pb-10 flex flex-col space-y-3 animate-in fade-in slide-in-from-bottom-4 duration-1000 delay-500">
        {syncStep === "syncing" && (
          <WideButton
            onClick={handleSkipImport}
            variant="transparent"
            label="Skip and Finish Later"
            className="text-[10px] uppercase tracking-widest text-brand-gray/60 hover:text-brand-gray"
          />
        )}
        {(syncStep === "authorizing" || syncStep === "error") && (
          <WideButton
            onClick={goBack}
            variant="secondary"
            label="Cancel and Return"
          />
        )}
      </div>
    </div>
  )
}
