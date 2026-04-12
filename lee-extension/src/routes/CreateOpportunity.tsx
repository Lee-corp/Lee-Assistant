import React from 'react';
import { UserMessage, AssistantMessage, ErrorMessage, ConfirmationMessage } from '~Shared/UI/ChatMessages';
import { useCreateOpportunityByChat } from '~Shared/Hooks';
import { CreateOpportunityHeader } from './CreateOpportunity/CreateOpportunityHeader';
import { ChatInput } from './ChatScreen/ChatInput';

export const CreateOpportunity = ({ isWidget = false, onCloseWidget }: { isWidget?: boolean; onCloseWidget?: () => void }) => {
  const {
    entries,
    isLoading,
    conversationActive,
    messagesEndRef,
    handleSend,
    handleResolve,
    handleFinish,
    handleExit,
    hasPendingConfirmation
  } = useCreateOpportunityByChat({ isWidget, onCloseWidget });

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
          {entries.map((entry) => {
            if (entry.type === 'user') {
              return <UserMessage key={entry.id} content={entry.content} />;
            }
            if (entry.type === 'assistant') {
              return <AssistantMessage key={entry.id} content={entry.content} />;
            }
            if (entry.type === 'error') {
              return <ErrorMessage key={entry.id} message={entry.content} retryAction={() => { }} />;
            }
            if (entry.type === 'confirmation' && entry.confirmation) {
              return (
                <ConfirmationMessage
                  key={entry.id}
                  options={entry.confirmation.options}
                  onResolve={(decisions) => handleResolve(entry.id, decisions)}
                  isLoading={isLoading && !entry.confirmation.resolved}
                  resolved={entry.confirmation.resolved}
                />
              );
            }
            return null;
          })}

          {isLoading && !hasPendingConfirmation && (
            <div className="animate-in fade-in zoom-in slide-in-from-bottom-2">
              <AssistantMessage loading content="" />
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {!hasPendingConfirmation && (
        <ChatInput
          onSendMessage={async (text) => {
            await handleSend(text);
          }}
          disabled={isLoading}
          allowAttachments={false}
        />
      )}
    </div>
  );
};

export default CreateOpportunity;
