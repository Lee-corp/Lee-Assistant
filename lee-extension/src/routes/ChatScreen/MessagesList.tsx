import React, { useEffect, useRef } from 'react';
import { Button, Icons } from '~Shared/UI';
import { UserMessage, AssistantMessage, ErrorMessage, SystemMessage, ConfirmationMessage } from '~Shared/UI/ChatMessages';

interface MessagesListProps {
  messageHistory: any;
  newMessage: any;
  hasMessages: boolean;
  onStartConversation: () => void;
  opportunityName: string;
}

const NewChatFallback = ({ onStartConversation, opportunityName, isLoading }: { onStartConversation: () => void, opportunityName: string, isLoading: boolean }) => {
  return (
    <div className="flex-1 overflow-y-auto p-6 h-full flex items-center justify-center">
      <div className="text-center max-w-sm mx-auto animate-in fade-in slide-in-from-bottom-4 duration-1000">
        {/* Focal Point Icon */}
        <div className="relative mb-6 flex justify-center">
          <Icons.Message className="w-8 h-8 text-slate-900/10" />
        </div>

        <h3 className="text-xl font-semibold text-slate-900 mb-3 tracking-tight">
          Ready to explore?
        </h3>

        <p className="text-xs font-medium text-slate-500 mb-10 leading-relaxed max-w-[280px] mx-auto">
          Start a conversation with Lee to unlock deep insights for <span className="text-brand-indigo font-semibold">"{opportunityName}"</span>.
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
  );
};

export const MessagesList = ({
  messageHistory,
  newMessage,
  hasMessages,
  onStartConversation,
  opportunityName
}: MessagesListProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const observerTarget = useRef<HTMLDivElement>(null);

  const { data: messages = [], isFetchingNextPage, hasNextPage, fetchNextPage } = messageHistory;

  // Smooth scroll logic...
  const lastLatestMessageIdRef = useRef<string | null>(null);
  const isInitialLoad = useRef(true);

  useEffect(() => {
    if (!observerTarget.current || !hasNextPage || isFetchingNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          fetchNextPage();
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(observerTarget.current);

    return () => {
      observer.disconnect();
    };
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  useEffect(() => {
    const newestMessageId = messages[messages.length - 1]?.id || null;
    const isActuallyNewMessage = newestMessageId !== lastLatestMessageIdRef.current;

    if (isInitialLoad.current || newMessage.isLoading || (isActuallyNewMessage && !isFetchingNextPage)) {
      if (scrollRef.current) {
        scrollRef.current.scrollTo({
          top: 0,
          behavior: 'smooth'
        });
      }
      isInitialLoad.current = false;
    }

    lastLatestMessageIdRef.current = newestMessageId;
  }, [messages, newMessage.isLoading, isFetchingNextPage]);

  if (!hasMessages && !newMessage.isLoading && !messageHistory.isPending) {
    return (
      <NewChatFallback
        onStartConversation={onStartConversation}
        opportunityName={opportunityName}
        isLoading={newMessage.isLoading}
      />
    );
  }

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 h-full flex flex-col-reverse scroll-smooth">
      <div className="max-w-3xl mx-auto w-full flex flex-col-reverse gap-3">
        {newMessage?.isLoading && (
          <div className="animate-in fade-in zoom-in slide-in-from-bottom-2">
            {(() => {
              if (!newMessage) return null;
              if (newMessage.state === 'loading') {
                return <AssistantMessage loading content="" />;
              } else if (newMessage.state === 'error') {
                return <ErrorMessage message={newMessage.message || "An error occurred"} retryAction={() => { }} />;
              }
              return null;
            })()}
          </div>
        )}

        {[...(messages || [])].reverse().map((message: any) => {
          const messageKey = message.id;

          if (message.role === 'user') {
            return <UserMessage key={messageKey} content={message.content} isVocal={message.isVocal} attachments={message.attachments} />;
          } else if (message.role === 'error') {
            return <ErrorMessage key={messageKey} message={message.content} retryAction={() => { }} />;
          } else if (message.role === 'system') {
            return <SystemMessage key={messageKey} message={message.content} type={message.type} />;
          } else {
            if (message.type === 'confirmation' && message.confirmation) {
              return (
                <ConfirmationMessage
                  key={messageKey}
                  options={message.confirmation.options}
                  onResolve={() => { }} // Resolve logic can be plugged in later
                  isLoading={false}
                  resolved={message.resolved}
                />
              )
            }
            return <AssistantMessage key={messageKey} content={message.content} buttons={message.buttons} onButtonClick={() => { }} />;
          }
        })}

        {/* Target for intersection to load older messages */}
        <div ref={observerTarget} className="w-full flex justify-center py-2 h-10 min-h-[40px] shrink-0">
          {isFetchingNextPage && (
            <div className="flex items-center space-x-2 animate-pulse bg-brand-gray-light px-4 py-2 rounded-full border border-gray-200 shadow-sm opacity-80">
              <div className="w-1.5 h-1.5 bg-brand-gray rounded-full" />
              <div className="w-1.5 h-1.5 bg-brand-gray rounded-full" />
              <div className="w-1.5 h-1.5 bg-brand-gray rounded-full" />
              <span className="text-micro font-bold uppercase tracking-wider text-brand-gray ml-2">Loading older...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
