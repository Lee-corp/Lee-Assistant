import type { EventSourceMessage } from "@microsoft/fetch-event-source"
import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useState } from "react"

import { BASE_URL } from "~Shared/Api"
import { useAuthContext, useSync, useUserContext } from "~Shared/Context"
import { useRouting } from "~Shared/Context/RoutingContext"
import { useSalesforceConnect } from "~Shared/Hooks"
import { Icons, WideButton } from "~Shared/UI"

type SyncSteps = "authorizing" | "syncing" | "readyEarly" | "finished" | "error"

export const ConnectingSF = () => {
  const { navigate, goBack } = useRouting()
  const { token } = useAuthContext()
  const { hasCompletedOnboarding } = useUserContext()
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

  // Existing users are already onboarded — don't route them through the
  // integrations step again; only new users need to see it.
  const nextRoute = hasCompletedOnboarding ? "/opportunities" : "/setup-integrations"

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
    setError(null)
    resetSync()
    setSyncStep("authorizing")
    handleLaunchSFConnectingFlow()
  }

  const handleFinished = () => {
    navigate(nextRoute)
  }

  const handleViewEarly = () => {
    navigate(nextRoute)
  }

  const handleSkipImport = () => {
    setError(null)
    resetSync()
    navigate(nextRoute)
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
    if ((isError || ConnectionError || syncError) && syncStep !== "finished") {
      setSyncStep("error")
      setError(
        syncError ||
        "An error occurred during the connection process. Please try again."
      )
    } else if (!isError && !ConnectionError && !syncError) {
      setError(null)
    }
  }, [isError, ConnectionError, syncError, syncStep])

  useEffect(() => {
    if (syncStep === "authorizing") {
      handleLaunchSFConnectingFlow()
    }
  }, [])

  const getStepContent = () => {
    switch (syncStep) {
      case "authorizing":
        return {
          title: "Connecting",
          description: "Authorize the application in the new window.",
          showWarning: true,
          showLoading: true
        }
      case "syncing":
        return {
          title: "Syncing",
          description:
            totalRecords > 0
              ? `Importing... ${savedRecords} of ${totalRecords} (${progress}%)`
              : "Fetching opportunities...",
          showWarning: false,
          showLoading: true,
          showProgress: true,
          showInfoBanner: true
        }
      case "readyEarly":
        return {
          title: "Ready!",
          description: `${savedRecords} deals imported. More synced in background.`,
          showWarning: false,
          showLoading: true,
          showProgress: true,
          showEarlyView: true
        }
      case "finished":
        return {
          title: "Success!",
          description: `${savedRecords} deals synced and ready.`,
          showWarning: false,
          showLoading: false,
          showSuccess: true
        }
      case "error":
        return {
          title: "Error",
          description: "Connection failed. Please try again.",
          showWarning: false,
          showLoading: false,
          showError: true
        }
      default:
        return {
          title: "Processing",
          description: "Wait a moment...",
          showWarning: false,
          showLoading: true
        }
    }
  }

  const stepContent = getStepContent()

  return (
    <div className="flex flex-col items-center justify-center h-full bg-gradient-to-br from-gray-50 to-gray-100 px-8 py-12 selection:bg-blue-100 font-sans">
      <div className="w-full max-w-sm flex flex-col items-center text-center animate-in fade-in duration-1000">

        {/* Salesforce Connection Hero */}
        <div className="mb-12 relative group">
          <div className="absolute inset-0 bg-blue-400/20 rounded-full blur-3xl group-hover:bg-blue-400/30 transition-all duration-700" />
          <div className="relative flex items-center justify-center">
            <Icons.Salesforce className={`w-32 h-32 ${syncStep === 'syncing' ? 'animate-bounce' : ''}`} />
          </div>
        </div>

        <h2 className="text-3xl font-bold text-slate-900 tracking-tight mb-4">
          {stepContent.title}
        </h2>
        <p className="text-base font-normal text-brand-gray mb-12 leading-relaxed max-w-[240px] text-pretty">
          {stepContent.description}
        </p>

        {/* Premium Progress Section */}
        {stepContent.showProgress && (
          <div className="w-full mb-12 animate-in fade-in duration-700">
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-micro font-medium uppercase tracking-widest text-brand-gray">Status</span>
              <span className="text-micro font-medium uppercase tracking-widest text-blue-600">{progress}%</span>
            </div>
            <div className="w-full bg-slate-200/50 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-blue-500 h-full rounded-full transition-all duration-1000 ease-out shadow-sm"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Action Area */}
        <div className="w-full space-y-4 pt-2">
          {stepContent.showEarlyView && (
            <WideButton
              onClick={handleViewEarly}
              variant="primary"
              size="lg"
              label="Browse Now"
              className="animate-in fade-in slide-in-from-bottom-2 duration-500"
            />
          )}

          {stepContent.showSuccess && (
            <WideButton
              onClick={handleFinished}
              variant="primary"
              size="lg"
              label="See Opportunities"
            />
          )}

          {stepContent.showError && (
            <WideButton
              onClick={handleRetry}
              variant="danger"
              size="lg"
              label="Attempt Reconnection"
            />
          )}
        </div>

        {/* Minimal Banner/Alert Section */}
        {(stepContent.showWarning || stepContent.showInfoBanner || error) && (
          <div className="mt-12 w-full animate-in slide-in-from-bottom-2 duration-500 opacity-60">
            {stepContent.showWarning && (
              <p className="text-[10px] font-medium text-amber-800 tracking-wide uppercase">
                Keep the extension open
              </p>
            )}

            {stepContent.showInfoBanner && (
              <p className="text-[10px] font-medium text-blue-800 tracking-wide uppercase">
                Synchronizing datasets...
              </p>
            )}

            {error && (
              <p className="text-[10px] font-medium text-rose-800 tracking-wide uppercase">
                {error}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Footer Controls */}
      <div className="absolute bottom-10 left-0 right-0 px-8 flex flex-col items-center">
        {syncStep === "syncing" && (
          <button
            onClick={handleSkipImport}
            className="text-[10px] uppercase font-semibold tracking-widest text-brand-gray/60 hover:text-slate-900 transition-colors"
          >
            Skip and Finish Later
          </button>
        )}
        {(syncStep === "authorizing" || syncStep === "error") && (
          <button
            onClick={goBack}
            className="text-[10px] uppercase font-semibold tracking-widest text-brand-gray/60 hover:text-slate-900 transition-colors"
          >
            Cancel and Return
          </button>
        )}
      </div>
    </div>
  )
}

