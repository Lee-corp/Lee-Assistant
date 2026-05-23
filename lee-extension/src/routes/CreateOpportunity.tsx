import {
  AssistantMessage,
  ConfirmationMessage,
  ErrorMessage,
  UserMessage,
} from "~Shared/UI/ChatMessages"
import { useCreateOpportunityByChat } from "~Shared/Hooks"
import type { ChatEntry } from "~Shared/Hooks/useCreateOpportunityByChat"

import { ChatInput } from "./ChatScreen/ChatInput"
import { CreateOpportunityHeader } from "./CreateOpportunity/CreateOpportunityHeader"

const renderEntry = (
  entry: ChatEntry,
  isLoading: boolean,
  onResolve: (id: string, decisions: Record<string, boolean>) => void,
) => {
  switch (entry.type) {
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
    case "confirmation": {
      if (entry.confirmation?.resolved) {
        const decisions = Object.values(entry.confirmation.resolved);
        const label = decisions.length > 0 && decisions.every(d => !d)
          ? "Action rejected."
          : "Action confirmed.";
        return (
          <p key={entry.id} className="ml-11 mb-3 text-xs italic text-slate-400 animate-in fade-in duration-300">
            {label}
          </p>
        );
      }
      return (
        <ConfirmationMessage
          key={entry.id}
          options={entry.confirmation?.options || []}
          onResolve={(decisions) => onResolve(entry.id, decisions)}
          isLoading={isLoading}
          error={null}
          resolved={entry.confirmation?.resolved}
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
          {entries.map((entry) => renderEntry(entry, isLoading, handleResolve))}

          {isLoading && !hasPendingConfirmation && (
            <div className="animate-in fade-in zoom-in slide-in-from-bottom-2">
              <AssistantMessage loading content="" />
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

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
