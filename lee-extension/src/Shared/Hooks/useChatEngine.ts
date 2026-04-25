import { useCallback, useMemo, useState } from "react"

import type {
  ChatTurnPayload,
  ConfirmationRequest,
  CreateOppResponse,
} from "~Shared/Api/chat.api"
import type { FollowUpButton } from "~Shared/Types"

// ──────────────────────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────────────────────

export type ConfirmationStatus =
  | { kind: "pending" }
  | { kind: "resolving"; decisions: Record<string, boolean> }
  | { kind: "resolved"; decisions: Record<string, boolean> }
  | { kind: "cancelled" }
  | { kind: "failed"; decisions: Record<string, boolean>; error: string }

export type ChatEntry =
  | {
      kind: "user"
      id: string
      content: string
      isVocal?: boolean
      attachments?: unknown[]
    }
  | {
      kind: "assistant"
      id: string
      content: string
      buttons?: FollowUpButton[]
    }
  | { kind: "error"; id: string; content: string }
  | { kind: "system"; id: string; content: string; subtype?: string }
  | {
      kind: "confirmation"
      id: string
      request: ConfirmationRequest
      status: ConfirmationStatus
    }

export type ConfirmationEntry = Extract<ChatEntry, { kind: "confirmation" }>

export type ChatTransport = (payload: ChatTurnPayload) => Promise<CreateOppResponse>

export interface ChatEngineOptions {
  transport: ChatTransport
  onResolved?: (
    response: CreateOppResponse,
    decisions: Record<string, boolean>,
  ) => void
  onSent?: (response: CreateOppResponse) => void
  initialEntries?: ChatEntry[]
}

// ──────────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────────

const makeId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

const extractErrorMessage = (err: unknown, fallback: string): string => {
  if (typeof err === "object" && err !== null) {
    const maybeAxios = err as {
      response?: { data?: { detail?: unknown; message?: unknown } }
      message?: unknown
    }
    const detail = maybeAxios.response?.data?.detail
    if (typeof detail === "string" && detail.length > 0) return detail
    const message = maybeAxios.response?.data?.message
    if (typeof message === "string" && message.length > 0) return message
    if (typeof maybeAxios.message === "string" && maybeAxios.message.length > 0) {
      return maybeAxios.message
    }
  }
  return fallback
}

const findPendingConfirmation = (
  entries: ChatEntry[],
): ConfirmationEntry | null => {
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const entry = entries[i]
    if (entry.kind === "confirmation" && entry.status.kind === "pending") {
      return entry
    }
  }
  return null
}

// ──────────────────────────────────────────────────────────────────────
// Hook
// ──────────────────────────────────────────────────────────────────────

export function useChatEngine({
  transport,
  onResolved,
  onSent,
  initialEntries,
}: ChatEngineOptions) {
  const [entries, setEntries] = useState<ChatEntry[]>(initialEntries ?? [])
  const [isSending, setIsSending] = useState(false)
  const [resolvingId, setResolvingId] = useState<string | null>(null)

  const pendingConfirmation = useMemo(
    () => findPendingConfirmation(entries),
    [entries],
  )

  const appendEntry = useCallback((entry: ChatEntry) => {
    setEntries((prev) => [...prev, entry])
  }, [])

  const updateEntry = useCallback(
    (id: string, patch: (entry: ChatEntry) => ChatEntry) => {
      setEntries((prev) => prev.map((e) => (e.id === id ? patch(e) : e)))
    },
    [],
  )

  const appendResponse = useCallback(
    (response: CreateOppResponse) => {
      if (response.type === "confirmation") {
        appendEntry({
          kind: "confirmation",
          id: makeId("confirm"),
          request: response.confirmation,
          status: { kind: "pending" },
        })
      } else {
        appendEntry({
          kind: "assistant",
          id: makeId("assistant"),
          content: response.content,
        })
      }
    },
    [appendEntry],
  )

  const cancelPendingConfirmation = useCallback(() => {
    setEntries((prev) => {
      const target = findPendingConfirmation(prev)
      if (!target) return prev
      return prev.map((e) =>
        e.id === target.id && e.kind === "confirmation"
          ? { ...e, status: { kind: "cancelled" } }
          : e,
      )
    })
  }, [])

  const sendMessage = useCallback(
    async (input: string) => {
      const text = input.trim()
      if (!text || isSending || resolvingId !== null) return

      // When a confirmation is still awaiting a decision, the backend
      // auto-rejects it once a new query arrives (see
      // handle_pending_deferred_tool_requests, default_action='reject').
      // Reflect that locally before firing the request so the user sees
      // the confirmation collapse immediately.
      cancelPendingConfirmation()

      appendEntry({ kind: "user", id: makeId("user"), content: text })
      setIsSending(true)
      try {
        const response = await transport({ query: text })
        appendResponse(response)
        onSent?.(response)
      } catch (err) {
        appendEntry({
          kind: "error",
          id: makeId("error"),
          content: extractErrorMessage(
            err,
            "Failed to process your request. Please try again.",
          ),
        })
      } finally {
        setIsSending(false)
      }
    },
    [
      appendEntry,
      appendResponse,
      cancelPendingConfirmation,
      isSending,
      onSent,
      resolvingId,
      transport,
    ],
  )

  const resolveConfirmation = useCallback(
    async (entryId: string, decisions: Record<string, boolean>) => {
      // Optimistically flip to "resolving" if the entry is still in a
      // resolvable state. The functional updater makes this a no-op when
      // the entry is already resolved/cancelled, and the confirmation
      // buttons are disabled via isLoading to prevent duplicate fires.
      updateEntry(entryId, (e) => {
        if (e.kind !== "confirmation") return e
        if (e.status.kind !== "pending" && e.status.kind !== "failed") return e
        return { ...e, status: { kind: "resolving", decisions } }
      })
      setResolvingId(entryId)
      try {
        const response = await transport({ decisions })
        updateEntry(entryId, (e) =>
          e.kind === "confirmation"
            ? { ...e, status: { kind: "resolved", decisions } }
            : e,
        )
        appendResponse(response)
        onResolved?.(response, decisions)
      } catch (err) {
        const message = extractErrorMessage(
          err,
          "Failed to submit your decision. Please try again.",
        )
        updateEntry(entryId, (e) =>
          e.kind === "confirmation"
            ? { ...e, status: { kind: "failed", decisions, error: message } }
            : e,
        )
      } finally {
        setResolvingId(null)
      }
    },
    [appendResponse, onResolved, transport, updateEntry],
  )

  const seedEntries = useCallback((next: ChatEntry[]) => {
    setEntries(next)
  }, [])

  const clearEntries = useCallback(() => {
    setEntries([])
  }, [])

  return {
    entries,
    isSending,
    resolvingId,
    pendingConfirmation,
    sendMessage,
    resolveConfirmation,
    cancelPendingConfirmation,
    seedEntries,
    clearEntries,
  }
}
