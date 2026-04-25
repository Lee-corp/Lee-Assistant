import { useQueryClient } from "@tanstack/react-query"

import { useRouting } from "~Shared/Context/RoutingContext"
import { useToast } from "~Shared/Context/ToastContext"
import { useConversationV2 } from "~Shared/Hooks"
import type { Opportunity } from "~Shared/Types"

import { ChatInput } from "./ChatScreen/ChatInput"
import { MessagesList } from "./ChatScreen/MessagesList"
import { OpportunityChatHeader } from "./ChatScreen/OpportunityChatHeader"

export const ChatScreen = ({
  isWidget = false,
  widgetOpportunity,
  onCloseWidget,
  onToggleDetails,
}: {
  isWidget?: boolean
  widgetOpportunity?: Opportunity
  onCloseWidget?: () => void
  onToggleDetails?: () => void
}) => {
  const { navigate, goBack, state } = useRouting<{ opportunity: Opportunity }>()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const opportunity: Opportunity | undefined = isWidget
    ? widgetOpportunity
    : state?.opportunity
  if (!opportunity) {
    throw new Error(
      "Creating a conversation without having an opportunity state is not allowed.",
    )
  }

  const handleConfirmationResolve = (
    _response: unknown,
    decisions: Record<string, boolean>,
  ) => {
    const isApproved = Object.values(decisions).some((v) => v)
    toast({
      message: isApproved ? "Action executed successfully" : "Action dismissed",
      type: isApproved ? "success" : "info",
    })
    queryClient.invalidateQueries({ queryKey: ["reminders"] })
  }

  const {
    currentConversation,
    messageHistory,
    isSending,
    resolvingId,
    sendMessage,
    resolveConfirmation,
  } = useConversationV2({
    opportunity,
    onResolved: handleConfirmationResolve,
  })

  const handleStartConversation = async () => {
    await sendMessage("✋")
  }

  const handleOpenOpportunityDetails = () => {
    if (isWidget && onToggleDetails) {
      onToggleDetails()
    } else {
      navigate("/opportunity-details", { state: { opportunity } })
    }
  }

  const handleSendMessage = async (messageToSend: string) => {
    // The engine auto-cancels any pending confirmation — no explicit ignore
    // call needed; the backend auto-rejects it on the next turn too.
    await sendMessage(messageToSend)
  }

  const hasMessages = messageHistory.entries.length > 0
  const isLoadingConfig =
    messageHistory.isPending || currentConversation.isPending
  const isInputDisabled =
    isSending || currentConversation.isPending || resolvingId !== null

  if (isLoadingConfig) {
    return (
      <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100">
        <OpportunityChatHeader
          opportunity={opportunity}
          isWidget={isWidget}
          onCloseWidget={onCloseWidget}
          onNavigateBack={goBack}
          onOpenDetails={handleOpenOpportunityDetails}
        />
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center animate-in fade-in slide-in-from-bottom-2">
            <div className="w-12 h-12 border-4 border-brand-indigo/30 border-t-brand-indigo rounded-full animate-spin mb-4 shadow-sm" />
            <p className="text-brand-indigo font-bold uppercase tracking-wider text-xs">
              Loading conversation...
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 font-sans">
      <OpportunityChatHeader
        opportunity={opportunity}
        isWidget={isWidget}
        onCloseWidget={onCloseWidget}
        onNavigateBack={goBack}
        onOpenDetails={handleOpenOpportunityDetails}
      />

      <MessagesList
        entries={messageHistory.entries}
        historyQuery={messageHistory}
        isSending={isSending}
        resolvingId={resolvingId}
        hasMessages={hasMessages}
        onStartConversation={handleStartConversation}
        opportunityName={opportunity.name}
        onResolveConfirmation={resolveConfirmation}
      />

      {(hasMessages || isSending) && (
        <ChatInput
          onSendMessage={handleSendMessage}
          disabled={isInputDisabled}
        />
      )}
    </div>
  )
}

export default ChatScreen
