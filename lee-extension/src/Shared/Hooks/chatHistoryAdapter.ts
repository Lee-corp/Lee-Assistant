import type { ConfirmationRequest } from "~Shared/Api/chat.api"
import type { ChatMessage } from "~Shared/Types"

import type { ChatEntry } from "./useChatEngine"

const CONFIRMATION_REQUESTED_PREFIX = "[confirmation_requested:"
const CONFIRMATION_REQUESTED_LEGACY = "[confirmation_requested]"
const CONFIRMATION_RESOLVED_MARKER = "[confirmation_resolved]"

interface ParsedConfirmationPayload {
  options: ConfirmationRequest["options"]
}

const parseConfirmationPayload = (
  content: string,
): ParsedConfirmationPayload | null => {
  if (!content.startsWith(CONFIRMATION_REQUESTED_PREFIX)) return null
  try {
    const json = content.slice(CONFIRMATION_REQUESTED_PREFIX.length, -1)
    const parsed = JSON.parse(json) as ParsedConfirmationPayload
    if (!parsed || !Array.isArray(parsed.options)) return null
    return parsed
  } catch {
    return null
  }
}

/**
 * Convert the backend-persisted message stream into typed {@link ChatEntry}s.
 *
 * The backend stamps two internal sentinels into message content:
 *   • assistant `[confirmation_requested:{json}]` — the confirmation payload
 *   • user `[confirmation_resolved]` — marker that the next turn resolved it
 *
 * A confirmation is considered resolved if it's immediately followed by the
 * resolved marker; otherwise the user moved on (typed something else, ignored
 * the prompt, reloaded mid-flight) and the backend auto-rejected it.
 */
export function dbMessagesToChatEntries(messages: ChatMessage[]): ChatEntry[] {
  const entries: ChatEntry[] = []

  for (let i = 0; i < messages.length; i += 1) {
    const message = messages[i]

    // Skip the resolution sentinel entirely — it's an implementation detail.
    if (
      message.role === "user" &&
      message.content === CONFIRMATION_RESOLVED_MARKER
    ) {
      continue
    }

    if (message.role === "user") {
      entries.push({
        kind: "user",
        id: message.id,
        content: message.content,
        isVocal: (message as { isVocal?: boolean }).isVocal,
        attachments: (message as { attachments?: unknown[] }).attachments,
      })
      continue
    }

    if (message.role === "error") {
      entries.push({ kind: "error", id: message.id, content: message.content })
      continue
    }

    if (message.role === "system") {
      entries.push({
        kind: "system",
        id: message.id,
        content: message.content,
        subtype: message.type,
      })
      continue
    }

    // assistant
    if (message.content === CONFIRMATION_REQUESTED_LEGACY) {
      // Legacy marker without payload — nothing actionable to render.
      continue
    }

    const parsed = parseConfirmationPayload(message.content)
    if (parsed) {
      const next = messages[i + 1]
      const wasResolved =
        next?.role === "user" && next.content === CONFIRMATION_RESOLVED_MARKER
      entries.push({
        kind: "confirmation",
        id: message.id,
        request: { options: parsed.options },
        // We don't know the specific decisions once persisted — surface the
        // outcome category so the UI can label past confirmations.
        status: wasResolved ? { kind: "resolved", decisions: {} } : { kind: "cancelled" },
      })
      continue
    }

    entries.push({
      kind: "assistant",
      id: message.id,
      content: message.content,
      buttons: message.buttons,
    })
  }

  return entries
}

/**
 * If the freshest persisted message is a still-pending confirmation (user
 * reloaded the tab before responding), extract it so the caller can adopt it
 * into the live engine. Returns `null` when there's nothing to adopt.
 */
export function extractTrailingPendingConfirmation(
  messages: ChatMessage[],
): { id: string; request: ConfirmationRequest } | null {
  if (messages.length === 0) return null
  const last = messages[messages.length - 1]
  if (last.role !== "assistant") return null
  const parsed = parseConfirmationPayload(last.content)
  if (!parsed) return null
  return { id: last.id, request: { options: parsed.options } }
}
