import React from 'react';
import { useRouting } from '~Shared/Context/RoutingContext';
import { useConversationV2 } from '~Shared/Hooks';
import type { Opportunity } from '~Shared/Types';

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

  const opportunity: Opportunity | undefined = isWidget ? widgetOpportunity : state?.opportunity;
  if (!opportunity) {
    throw "Creating a conversation without having an opportunity state is not allowed."
  }

  const { newMessage, currentConversation, messageHistory } = useConversationV2({ opportunity })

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

  const handleSendMessage = async (messageToSend: string) => {
    await newMessage.send(messageToSend);
  };

  const hasMessages = Boolean(messageHistory.data && messageHistory.data.length > 0);
  const isLoadingConfig = messageHistory.isPending || currentConversation.isPending;
  const isInputDisabled = newMessage.isLoading || currentConversation.isPending;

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
            <p className="text-brand-indigo font-bold uppercase tracking-wider text-xs">Loading conversation...</p>
          </div>
        </div>
      </div>
    );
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
        messageHistory={messageHistory}
        newMessage={newMessage}
        hasMessages={hasMessages}
        onStartConversation={handleStartConversation}
        opportunityName={opportunity.name}
      />

      {(hasMessages || newMessage.isLoading) && (
        <ChatInput 
          onSendMessage={handleSendMessage}
          disabled={isInputDisabled}
        />
      )}
    </div>
  );
};

export default ChatScreen;
