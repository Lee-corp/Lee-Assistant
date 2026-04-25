import {
  AssistantMessage,
  ConfirmationMessage,
  ErrorMessage,
  UserMessage,
} from "~Shared/UI/ChatMessages"
import { useCreateOpportunityByChat } from "~Shared/Hooks"
import type { ChatEntry } from "~Shared/Hooks/useChatEngine"

import { ChatInput } from "./ChatScreen/ChatInput"
import { CreateOpportunityHeader } from "./CreateOpportunity/CreateOpportunityHeader"

const ConfirmationStatusBanner = ({ label }: { label: string }) => (
  <p className="ml-11 mb-3 text-xs italic text-slate-400 animate-in fade-in duration-300">
    {label}
  </p>
)

const renderEntry = (
  entry: ChatEntry,
  resolvingId: string | null,
  onResolve: (id: string, decisions: Record<string, boolean>) => void,
) => {
  switch (entry.kind) {
    case "user":
      return <UserMessage key={entry.id} content={entry.content} />
    case "assistant":
      return <AssistantMessage key={entry.id} content={entry.content} />
    case "error":
      return (
        <ErrorMessage
          key={entry.id}
          message={entry.content}
          retryAction={() => {}}
        />
      )
    case "system":
      return <AssistantMessage key={entry.id} content={entry.content} />
    case "confirmation": {
      const { status } = entry
      if (status.kind === "cancelled") {
        return (
          <ConfirmationStatusBanner key={entry.id} label="Action cancelled." />
        )
      }
      if (status.kind === "resolved") {
        const decisions = Object.values(status.decisions)
        const label =
          decisions.length > 0 && decisions.every((d) => !d)
            ? "Action rejected."
            : "Action confirmed."
        return <ConfirmationStatusBanner key={entry.id} label={label} />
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

export const CreateOpportunity = ({
  isWidget = false,
  onCloseWidget,
}: {
  isWidget?: boolean
  onCloseWidget?: () => void
}) => {
  const {
    entries,
    isLoading,
    resolvingId,
    conversationActive,
    messagesEndRef,
    handleSend,
    handleResolve,
    handleFinish,
    handleExit,
    hasPendingConfirmation,
  } = useCreateOpportunityByChat({ isWidget, onCloseWidget })

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 font-sans">
      <CreateOpportunityHeader
        isWidget={isWidget}
        conversationActive={conversationActive}
        onFinish={handleFinish}
        onExit={handleExit}
      />

      <div className="flex-1 overflow-y-auto p-4">
        <div className="max-w-3xl mx-auto w-full flex flex-col gap-3">
          {entries.map((entry) => renderEntry(entry, resolvingId, handleResolve))}

          {isLoading && !hasPendingConfirmation && (
            <div className="animate-in fade-in zoom-in slide-in-from-bottom-2">
              <AssistantMessage loading content="" />
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/*
        The input stays visible even while a confirmation is pending: typing
        a new message auto-cancels it (backend rejects the deferred tool,
        engine marks the entry cancelled) and sends the new query.
      */}
      <ChatInput
        onSendMessage={async (text) => {
          await handleSend(text)
        }}
        disabled={isLoading}
        allowAttachments={false}
      />
    </div>
  )
}

export default CreateOpportunity
