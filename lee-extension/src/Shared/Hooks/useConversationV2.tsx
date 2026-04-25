import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useEffect, useMemo, useRef } from "react"

import { getMessages, sendMessage as sendMessageApi } from "~Shared/Api"
import { useRouting } from "~Shared/Context/RoutingContext"
import type { ChatMessage, Opportunity } from "~Shared/Types"

import {
  dbMessagesToChatEntries,
  extractTrailingPendingConfirmation,
} from "./chatHistoryAdapter"
import { useChatEngine, type ChatEntry } from "./useChatEngine"

const PAGE_SIZE = 20

interface ConversationV2Options {
  opportunity?: Opportunity
  onResolved?: (
    response: unknown,
    decisions: Record<string, boolean>,
  ) => void
}

export function useConversationV2(options: ConversationV2Options = {}) {
  const { state: routingState } = useRouting<{ opportunity: Opportunity }>()
  const queryClient = useQueryClient()
  const opportunity: Opportunity | undefined =
    options.opportunity || routingState?.opportunity

  if (!opportunity) {
    throw new Error(
      "Creating a conversation without having an opportunity state or opportunity in options is not allowed.",
    )
  }

  const currentConversationQuery = useQuery({
    queryKey: ["conversation", opportunity.id],
    queryFn: () => opportunity,
  })

  const messageHistoryQuery = useInfiniteQuery({
    queryKey: ["messages", opportunity.id],
    queryFn: async ({ pageParam = 0 }) => {
      const messages = await getMessages(
        opportunity.id,
        pageParam as number,
        PAGE_SIZE,
      )
      return messages
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < PAGE_SIZE ? undefined : allPages.length * PAGE_SIZE,
  })

  // Flatten pages oldest → newest.
  const dbMessages: ChatMessage[] = useMemo(
    () => messageHistoryQuery.data?.pages?.slice().reverse().flat() ?? [],
    [messageHistoryQuery.data],
  )

  const dbEntries = useMemo(() => dbMessagesToChatEntries(dbMessages), [
    dbMessages,
  ])

  const engine = useChatEngine({
    transport: (payload) => sendMessageApi(opportunity.id, payload),
    onResolved: (response, decisions) => {
      options.onResolved?.(response, decisions)
      // Refresh the DB view so future reloads show the persisted confirmation
      // and its resolution. The session entries stay authoritative for what
      // the user sees *now*; they're cleared on remount.
      queryClient.invalidateQueries({
        queryKey: ["messages", opportunity.id],
      })
    },
    onSent: () => {
      queryClient.invalidateQueries({
        queryKey: ["messages", opportunity.id],
      })
    },
  })

  // If the user reloaded with an unresolved confirmation at the tail of
  // history, lift it into the engine so buttons work. Only run once per
  // mount / per opportunity.
  const adoptedForOpportunity = useRef<string | null>(null)
  useEffect(() => {
    if (adoptedForOpportunity.current === opportunity.id) return
    if (!messageHistoryQuery.isSuccess) return
    const pending = extractTrailingPendingConfirmation(dbMessages)
    adoptedForOpportunity.current = opportunity.id
    if (pending) {
      engine.seedEntries([
        {
          kind: "confirmation",
          id: pending.id,
          request: pending.request,
          status: { kind: "pending" },
        },
      ])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messageHistoryQuery.isSuccess, opportunity.id])

  // Visible entries: DB history minus the trailing pending confirmation
  // (the engine owns that one to avoid a duplicate render), followed by live
  // session entries.
  const entries: ChatEntry[] = useMemo(() => {
    const engineIds = new Set(engine.entries.map((e) => e.id))
    const history = dbEntries.filter((e) => !engineIds.has(e.id))
    return [...history, ...engine.entries]
  }, [dbEntries, engine.entries])

  return {
    opportunity,
    currentConversation: currentConversationQuery,
    messageHistory: {
      ...messageHistoryQuery,
      entries,
    },
    isSending: engine.isSending,
    resolvingId: engine.resolvingId,
    pendingConfirmation: engine.pendingConfirmation,
    sendMessage: engine.sendMessage,
    resolveConfirmation: engine.resolveConfirmation,
  }
}
