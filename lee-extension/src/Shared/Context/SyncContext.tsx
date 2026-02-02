import { useQueryClient } from "@tanstack/react-query"
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState
} from "react"

import { BASE_URL } from "../Api/client.api"
import { getLastSyncStatus, startAsyncSync } from "../Api/opportunities.api"
import type { SyncProgressEvent } from "../Api/opportunities.api"
import { useAuthContext } from "./AuthContext"

interface SyncState {
  isConnected: boolean
  isSyncing: boolean
  syncId: string | null
  progress: number
  totalRecords: number
  savedRecords: number
  hasFirstBatch: boolean
  phase: SyncProgressEvent["phase"] | null
  error: string | null
}

interface SyncContextValue extends SyncState {
  startSync: () => Promise<void>
  resetSync: () => void
}

const initialState: SyncState = {
  isConnected: false,
  isSyncing: false,
  syncId: null,
  progress: 0,
  totalRecords: 0,
  savedRecords: 0,
  hasFirstBatch: false,
  phase: null,
  error: null
}

const SyncContext = createContext<SyncContextValue | undefined>(undefined)

export const SyncProvider: React.FC<{ children: React.ReactNode }> = ({
  children
}) => {
  const [state, setState] = useState<SyncState>(initialState)
  const eventSourceRef = useRef<EventSource | null>(null)
  const lastInvalidatedRef = useRef(0)
  const hasFirstBatchRef = useRef(false)
  const queryClient = useQueryClient()
  const { token } = useAuthContext()

  useEffect(() => {
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close()
      }
    }
  }, [])

  const subscribeToProgress = useCallback(
    (syncId: string) => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close()
      }

      const sseUrl = `${BASE_URL}/opportunities/sync/${syncId}/progress`

      const eventSource = new EventSource(sseUrl)
      eventSourceRef.current = eventSource

      eventSource.onmessage = (event) => {
        try {
          const data: SyncProgressEvent = JSON.parse(event.data)

          setState((prev) => ({
            ...prev,
            progress: data.progress,
            totalRecords: data.totalRecords,
            savedRecords: data.savedRecords,
            phase: data.phase,
            hasFirstBatch: prev.hasFirstBatch || data.savedRecords > 0,
            error: data.message || null
          }))

          // Optimization: Only invalidate queries on first batch and every 20% progress
          if (data.savedRecords > 0) {
            let shouldInvalidate = false
            const currentProgress = data.progress

            // Always invalidate on first batch for early access
            if (!hasFirstBatchRef.current) {
              shouldInvalidate = true
              hasFirstBatchRef.current = true
            }
            // Then only invalidate every 20% (20, 40, 60, 80, 100)
            else if (
              Math.floor(currentProgress / 20) >
              Math.floor(lastInvalidatedRef.current / 20)
            ) {
              shouldInvalidate = true
              lastInvalidatedRef.current = currentProgress
            }

            if (shouldInvalidate) {
              queryClient.invalidateQueries({ queryKey: ["opportunities"] })
            }
          }

          if (data.phase === "completed") {
            setState((prev) => ({
              ...prev,
              isSyncing: false,
              isConnected: true
            }))
            eventSource.close()
          }

          if (data.phase === "error") {
            setState((prev) => ({
              ...prev,
              isSyncing: false,
              error: data.message || "Sync failed"
            }))
            eventSource.close()
          }
        } catch (err) {
          console.error("Error parsing SSE data:", err)
        }
      }

      eventSource.onerror = (err) => {
        console.error("SSE connection error:", err)
        eventSource.close()
        setState((prev) => ({
          ...prev,
          isSyncing: false,
          error: "Connection lost. Please try again."
        }))
      }
    },
    [queryClient]
  )

  const startSync = useCallback(async () => {
    try {
      setState((prev) => ({
        ...prev,
        isSyncing: true,
        progress: 0,
        savedRecords: 0,
        totalRecords: 0,
        hasFirstBatch: false,
        phase: "fetching_ids",
        error: null
      }))

      lastInvalidatedRef.current = 0
      hasFirstBatchRef.current = false

      const { syncId } = await startAsyncSync()

      setState((prev) => ({
        ...prev,
        syncId
      }))

      subscribeToProgress(syncId)
    } catch (err) {
      console.error("Failed to start sync:", err)
      setState((prev) => ({
        ...prev,
        isSyncing: false,
        error: err instanceof Error ? err.message : "Failed to start sync"
      }))
    }
  }, [subscribeToProgress])

  const resetSync = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close()
    }
    setState(initialState)
    lastInvalidatedRef.current = 0
    hasFirstBatchRef.current = false
  }, [])

  useEffect(() => {
    resetSync()

    if (token) {
      getLastSyncStatus()
        .then((status) => {
          if (!status) return

          if (
            status.status === "completed" ||
            status.status === "failed" ||
            ["pending", "fetching_ids", "fetching_records", "saving"].includes(
              status.status
            )
          ) {
            let progress = 0
            if (status.status === "completed") {
              progress = 100
            } else if (status.totalRecords > 0) {
              progress = Math.round(
                (status.savedRecords / status.totalRecords) * 100
              )
            }

            setState((prev) => ({
              ...prev,
              isSyncing:
                status.status !== "completed" && status.status !== "failed",
              progress,
              syncId: status.id,
              error: status.error || null
            }))

            if (
              [
                "pending",
                "fetching_ids",
                "fetching_records",
                "saving"
              ].includes(status.status)
            ) {
              subscribeToProgress(status.id)
            }
          }
        })
        .catch((err) => {
          console.error("Failed to restore sync status:", err)
        })
    }
  }, [token, resetSync, subscribeToProgress])

  const value: SyncContextValue = {
    ...state,
    startSync,
    resetSync
  }

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>
}

export const useSync = (): SyncContextValue => {
  const context = useContext(SyncContext)
  if (!context) {
    throw new Error("useSync must be used within a SyncProvider")
  }
  return context
}

export default SyncContext
