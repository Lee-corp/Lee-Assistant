import { useRouting } from '~Shared/Context/RoutingContext';
import { useConversationV2, useIntegrations } from '~Shared/Hooks';
import type { Opportunity } from '~Shared/Types';
import { useToast } from '~Shared/Context/ToastContext';
import { useQueryClient } from '@tanstack/react-query';
import { CHAT_ATTACHMENTS_ENABLED } from '~Shared/Attachments/config';
import type { PendingAttachment } from '~Shared/Attachments/types';

import { OpportunityChatHeader } from './ChatScreen/OpportunityChatHeader';
import { MessagesList } from './ChatScreen/MessagesList';
import { ChatInput } from './ChatScreen/ChatInput';

export const ChatScreen = ({
  isWidget = false,
  widgetOpportunity,
  onCloseWidget,
  onToggleDetails
}: {
  isWidget?: boolean,
  widgetOpportunity?: Opportunity,
  onCloseWidget?: () => void,
  onToggleDetails?: () => void
}) => {
  const { navigate, goBack, state } = useRouting<{ opportunity: Opportunity }>();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isIntegrationActive } = useIntegrations();

  const opportunity: Opportunity | undefined = isWidget ? widgetOpportunity : state?.opportunity;
  if (!opportunity) {
    throw "Creating a conversation without having an opportunity state is not allowed."
  }

  const handleConfirmationResolve = (response: any, decisions: Record<string, boolean>) => {
    const isApproved = Object.values(decisions).some(v => v);
    if (isApproved) {
      toast({ message: "Action executed successfully", type: "success" });
    } else {
      toast({ message: "Action dismissed", type: "info" });
    }
    queryClient.invalidateQueries({ queryKey: ["reminders"] });
  };

  const {
    newMessage,
    currentConversation,
    messageHistory,
    resolveConfirmation,
    isResolvingConfirmation,
    resolveConfirmationError,
    ignoreConfirmation,
    mode,
    toggleMode,
    attachmentsByMessageId,
  } = useConversationV2({ opportunity, onResolved: handleConfirmationResolve })

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      toggleMode();
    }
  };

  const handleStartConversation = async () => {
    const welcomeMessage = `✋`;
    await newMessage.send(welcomeMessage);
  };

  const handleOpenOpportunityDetails = () => {
    if (isWidget && onToggleDetails) {
      onToggleDetails()
    } else {
      navigate('/opportunity-details', { state: { opportunity } })
    }
  };

  const handleSendMessage = async (messageToSend: string, attachments?: PendingAttachment[]) => {
    if (isResolvingConfirmation) {
      ignoreConfirmation();
    }
    await newMessage.send(messageToSend, { attachments });
  };

  const hasMessages = Boolean(messageHistory.data && messageHistory.data.length > 0);
  const isLoadingConfig = messageHistory.isPending || currentConversation.isPending;
  const isInputDisabled = newMessage.isLoading || currentConversation.isPending || isResolvingConfirmation;

  if (isLoadingConfig) {
    return (
      <div className={`flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 ${mode === 'todo' ? 'mode-todo' : ''}`}>
        <OpportunityChatHeader
          opportunity={opportunity}
          isWidget={isWidget}
          onCloseWidget={onCloseWidget}
          onNavigateBack={goBack}
          onOpenDetails={handleOpenOpportunityDetails}
        />
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center animate-in fade-in slide-in-from-bottom-2">
            <div className={`w-12 h-12 border-4 rounded-full animate-spin mb-4 shadow-sm ${mode === 'todo' ? 'border-orange-300 border-t-orange-500' : 'border-brand-indigo/30 border-t-brand-indigo'}`} />
            <p className={`font-bold uppercase tracking-wider text-xs ${mode === 'todo' ? 'text-orange-600' : 'text-brand-indigo'}`}>Loading conversation...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      tabIndex={-1}
      className={`flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 font-sans outline-none ${mode === 'todo' ? 'mode-todo' : ''}`}
      onKeyDown={handleKeyDown}
    >
      <OpportunityChatHeader
        opportunity={opportunity}
        isWidget={isWidget}
        onCloseWidget={onCloseWidget}
        onNavigateBack={goBack}
        onOpenDetails={handleOpenOpportunityDetails}
        hasMessages={hasMessages}
      />

      <MessagesList
        messageHistory={messageHistory}
        newMessage={newMessage}
        hasMessages={hasMessages}
        onStartConversation={handleStartConversation}
        opportunityName={opportunity.name}
        onResolveConfirmation={resolveConfirmation}
        isResolvingConfirmation={isResolvingConfirmation}
        resolveConfirmationError={resolveConfirmationError}
        attachmentsByMessageId={attachmentsByMessageId}
      />

      {
        (hasMessages || newMessage.isLoading) && (
          <>
            <ChatInput
              onSendMessage={handleSendMessage}
              onSwitchMode={toggleMode}
              mode={mode}
              disabled={isInputDisabled}
              allowAttachments={CHAT_ATTACHMENTS_ENABLED && isIntegrationActive('attachments')}
              allowModeSwitch
            />
          </>
        )
      }
    </div>
  );
};

export default ChatScreen;

