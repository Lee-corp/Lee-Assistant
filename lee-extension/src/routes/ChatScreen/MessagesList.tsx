import { useEffect, useRef } from "react"

import type { InfiniteData, UseInfiniteQueryResult } from "@tanstack/react-query"

import { Button, Icons } from "~Shared/UI"
import {
  AssistantMessage,
  ConfirmationMessage,
  ErrorMessage,
  SystemMessage,
  UserMessage,
} from "~Shared/UI/ChatMessages"
import type {
  ChatEntry,
  ConfirmationEntry,
} from "~Shared/Hooks/useChatEngine"
import type { ChatMessage } from "~Shared/Types"

interface MessagesListProps {
  entries: ChatEntry[]
  historyQuery: UseInfiniteQueryResult<InfiniteData<ChatMessage[]>, Error>
  isSending: boolean
  resolvingId: string | null
  hasMessages: boolean
  onStartConversation: () => void
  opportunityName: string
  onResolveConfirmation: (
    entryId: string,
    decisions: Record<string, boolean>,
  ) => void
}

const NewChatFallback = ({
  onStartConversation,
  opportunityName,
  isLoading,
}: {
  onStartConversation: () => void
  opportunityName: string
  isLoading: boolean
}) => (
  <div className="flex-1 overflow-y-auto p-6 h-full flex items-center justify-center">
    <div className="text-center max-w-sm mx-auto animate-in fade-in slide-in-from-bottom-4 duration-1000">
      <div className="relative mb-6 flex justify-center">
        <Icons.Message className="w-8 h-8 text-slate-900/10" />
      </div>
      <h3 className="text-xl font-semibold text-slate-900 mb-3 tracking-tight">
        Ready to explore?
      </h3>
      <p className="text-xs font-medium text-slate-500 mb-10 leading-relaxed max-w-[280px] mx-auto">
        Start a conversation with Lee to unlock deep insights for{" "}
        <span className="text-brand-indigo font-semibold">
          "{opportunityName}"
        </span>
        .
      </p>
      <div className="flex justify-center">
        <Button
          onClick={onStartConversation}
          loading={isLoading}
          variant="primary"
          size="lg"
          label="Start Conversation"
          className="px-8"
        />
      </div>
    </div>
  </div>
)

const ConfirmationStatusBanner = ({ entry }: { entry: ConfirmationEntry }) => {
  const label = (() => {
    switch (entry.status.kind) {
      case "resolved": {
        const decisions = Object.values(entry.status.decisions)
        if (decisions.length > 0 && decisions.every((d) => d === false)) {
          return "Action rejected."
        }
        if (decisions.length === 0) return "Action confirmed."
        return decisions.every((d) => d) ? "Action approved." : "Actions submitted."
      }
      case "cancelled":
        return "Action cancelled."
      default:
        return null
    }
  })()
  if (!label) return null
  return (
    <p className="ml-11 mb-3 text-xs italic text-slate-400 animate-in fade-in duration-300">
      {label}
    </p>
  )
}

const renderEntry = (
  entry: ChatEntry,
  resolvingId: string | null,
  onResolve: (id: string, decisions: Record<string, boolean>) => void,
) => {
  switch (entry.kind) {
    case "user":
      return (
        <UserMessage
          key={entry.id}
          content={entry.content}
          isVocal={entry.isVocal}
          attachments={entry.attachments as never}
        />
      )
    case "assistant":
      return (
        <AssistantMessage
          key={entry.id}
          content={entry.content}
          buttons={entry.buttons}
          onButtonClick={() => {}}
        />
      )
    case "error":
      return (
        <ErrorMessage key={entry.id} message={entry.content} retryAction={() => {}} />
      )
    case "system":
      return (
        <SystemMessage
          key={entry.id}
          message={entry.content}
          type={entry.subtype}
        />
      )
    case "confirmation": {
      const { status } = entry
      if (status.kind === "resolved" || status.kind === "cancelled") {
        return <ConfirmationStatusBanner key={entry.id} entry={entry} />
      }
      const isResolving =
        status.kind === "resolving" || resolvingId === entry.id
      const error = status.kind === "failed" ? status.error : null
      return (
        <ConfirmationMessage
          key={entry.id}
          options={entry.request.options}
          onResolve={(decisions) => onResolve(entry.id, decisions)}
          isLoading={isResolving}
          error={error}
        />
      )
    }
  }
}

export const MessagesList = ({
  entries,
  historyQuery,
  isSending,
  resolvingId,
  hasMessages,
  onStartConversation,
  opportunityName,
  onResolveConfirmation,
}: MessagesListProps) => {
  const scrollRef = useRef<HTMLDivElement>(null)
  const observerTarget = useRef<HTMLDivElement>(null)

  const { isFetchingNextPage, hasNextPage, fetchNextPage } = historyQuery

  const lastLatestEntryIdRef = useRef<string | null>(null)
  const isInitialLoad = useRef(true)

  useEffect(() => {
    if (!observerTarget.current || !hasNextPage || isFetchingNextPage) return
    const observer = new IntersectionObserver(
      (intersections) => {
        if (intersections[0].isIntersecting) fetchNextPage()
      },
      { threshold: 0.1 },
    )
    observer.observe(observerTarget.current)
    return () => observer.disconnect()
  }, [fetchNextPage, hasNextPage, isFetchingNextPage])

  useEffect(() => {
    const newestEntryId = entries[entries.length - 1]?.id ?? null
    const isActuallyNew = newestEntryId !== lastLatestEntryIdRef.current
    if (isInitialLoad.current || isSending || (isActuallyNew && !isFetchingNextPage)) {
      scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" })
      isInitialLoad.current = false
    }
    lastLatestEntryIdRef.current = newestEntryId
  }, [entries, isSending, isFetchingNextPage])

  if (!hasMessages && !isSending && !historyQuery.isPending) {
    return (
      <NewChatFallback
        onStartConversation={onStartConversation}
        opportunityName={opportunityName}
        isLoading={isSending}
      />
    )
  }

  return (
    <div
      ref={scrollRef}
      className="flex-1 overflow-y-auto p-4 h-full flex flex-col-reverse scroll-smooth"
    >
      <div className="max-w-3xl mx-auto w-full flex flex-col-reverse gap-3">
        {isSending && (
          <div className="animate-in fade-in zoom-in slide-in-from-bottom-2">
            <AssistantMessage loading content="" />
          </div>
        )}

        {entries
          .slice()
          .reverse()
          .map((entry) => renderEntry(entry, resolvingId, onResolveConfirmation))}

        <div
          ref={observerTarget}
          className="w-full flex justify-center py-2 h-10 min-h-[40px] shrink-0"
        >
          {isFetchingNextPage && (
            <div className="flex items-center space-x-2 animate-pulse bg-brand-gray-light px-4 py-2 rounded-full border border-gray-200 shadow-sm opacity-80">
              <div className="w-1.5 h-1.5 bg-brand-gray rounded-full" />
              <div className="w-1.5 h-1.5 bg-brand-gray rounded-full" />
              <div className="w-1.5 h-1.5 bg-brand-gray rounded-full" />
              <span className="text-micro font-bold uppercase tracking-wider text-brand-gray ml-2">
                Loading older...
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
