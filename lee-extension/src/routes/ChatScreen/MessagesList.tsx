import { useEffect, useRef, useState } from 'react';
import { Button, Icons } from '~Shared/UI';
import { UserMessage, AssistantMessage, ErrorMessage, SystemMessage, ConfirmationMessage, EventMessage } from '~Shared/UI/ChatMessages';

interface MessagesListProps {
  messageHistory: any;
  newMessage: any;
  hasMessages: boolean;
  onStartConversation: () => void;
  opportunityName: string;
  onResolveConfirmation?: (decisions: Record<string, boolean>) => void;
  isResolvingConfirmation?: boolean;
  resolveConfirmationError?: string | null;
  attachmentsByMessageId?: Record<string, { name: string }[]>;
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
  opportunityName,
  onResolveConfirmation,
  isResolvingConfirmation = false,
  resolveConfirmationError = null,
  attachmentsByMessageId,
}: MessagesListProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const observerTarget = useRef<HTMLDivElement>(null);

  const { data: messages = [], isFetchingNextPage, hasNextPage, fetchNextPage } = messageHistory;

  // Smooth scroll logic...
  const lastLatestMessageIdRef = useRef<string | null>(null);
  const isInitialLoad = useRef(true);
  const [currentResolvingMessageId, setCurrentResolvingMessageId] = useState<string | null>(null);

  const handleResolve = (messageId: string, decisions: Record<string, boolean>) => {
    setCurrentResolvingMessageId(messageId);
    onResolveConfirmation?.(decisions);
  };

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

        {
          (() => {
            const allMessages: any[] = [...(messages || [])];

            // Pre-scan chronologically: find which [confirmation_requested] messages
            // were actually resolved (followed by [confirmation_resolved]) or ignored
            // (not resolved, but followed by ANY other message).
            const resolvedConfirmationIds = new Set<string>();
            const ignoredConfirmationIds = new Set<string>();
            for (let i = 0; i < allMessages.length - 1; i++) {
              const curr = allMessages[i];
              if (
                curr.role === 'assistant' &&
                (curr.content?.startsWith('[confirmation_requested:') || curr.content === '[confirmation_requested]')
              ) {
                const next = allMessages[i + 1];
                if (next.role === 'user' && next.content === '[confirmation_resolved]') {
                  resolvedConfirmationIds.add(curr.id);
                } else {
                  // If it's not resolved but followed by something else, it's ignored
                  ignoredConfirmationIds.add(curr.id);
                }
              }
            }

            // Helper: parse confirmation payload from DB message content
            const parseConfirmationContent = (content: string) => {
              try {
                const json = content.slice('[confirmation_requested:'.length, -1);
                return JSON.parse(json) as { options: any[] };
              } catch {
                return null;
              }
            };

            return allMessages.reverse().map((message: any) => {
              const messageKey = message.id;

              if (message.role === 'user') {
                if (message.content === '[confirmation_resolved]') return null;
                return <UserMessage key={messageKey} content={message.content} isVocal={message.isVocal} attachments={message.attachments || attachmentsByMessageId?.[message.id]} />;
              } else if (message.role === 'error') {
                return <ErrorMessage key={messageKey} message={message.content} retryAction={() => { }} />;
              } else if (message.role === 'system') {
                return <SystemMessage key={messageKey} message={message.content} type={message.type} />;
              } else if (message.role === 'event') {
                return (
                  <EventMessage
                    key={messageKey}
                    reminderTitle={message.reminder_title}
                    reminderDescription={message.reminder_description}
                    dismissedAt={message.dismissed_at}
                    createdAt={message.created_at}
                  />
                );
              } else {
                // DB-persisted confirmation message
                const isDbConfirmation = message.content?.startsWith('[confirmation_requested:');
                const isLegacyConfirmation = message.content === '[confirmation_requested]';

                if (isDbConfirmation || isLegacyConfirmation) {
                  const isResolved = resolvedConfirmationIds.has(message.id);
                  const isIgnored = ignoredConfirmationIds.has(message.id);

                  if (isResolved || isIgnored) {
                    return (
                      <p key={messageKey} className="ml-11 mb-3 text-xs italic text-slate-400 animate-in fade-in duration-300">
                        {isResolved ? "Todo has been created" : "Cancelled"}
                      </p>
                    );
                  }

                  // Unresolved — reconstruct the ConfirmationMessage from stored JSON
                  const parsed = isDbConfirmation ? parseConfirmationContent(message.content) : null;
                  if (parsed?.options) {
                    return (
                      <ConfirmationMessage
                        key={messageKey}
                        options={parsed.options}
                        onResolve={(decisions) => handleResolve(message.id, decisions)}
                        isLoading={isResolvingConfirmation && currentResolvingMessageId === message.id}
                        error={currentResolvingMessageId === message.id ? resolveConfirmationError : null}
                        resolved={undefined}
                      />
                    );
                  }
                  // Legacy format without JSON — hide it
                  return null;
                }

                // In-session confirmation (in cache, not yet persisted to DB)
                if (message.type === 'confirmation' && message.confirmation) {
                  if (message.resolved) {
                    return (
                      <p key={messageKey} className="ml-11 mb-3 text-xs italic text-slate-400 animate-in fade-in duration-300">
                        Todo has been created
                      </p>
                    );
                  }

                  return (
                    <ConfirmationMessage
                      key={messageKey}
                      options={message.confirmation.options}
                      onResolve={(decisions) => handleResolve(message.id, decisions)}
                      isLoading={isResolvingConfirmation && currentResolvingMessageId === message.id}
                      error={currentResolvingMessageId === message.id ? resolveConfirmationError : null}
                      resolved={message.resolved}
                    />
                  );
                }

                return <AssistantMessage key={messageKey} content={message.content} buttons={message.buttons} onButtonClick={() => { }} />;
              }
            });
          })()
        }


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
      </div >
    </div >
  );
};
