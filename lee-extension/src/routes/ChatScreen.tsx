import React, { useState, useRef, useEffect } from 'react';
import { useRouting } from '~Shared/Context/RoutingContext';
import { useConversation } from '~Shared/Hooks';
import type { Opportunity } from '~Shared/Types';
import { UserMessage, AssistantMessage, ErrorMessage, SystemMessage } from '~Shared/UI/ChatMessages';


export const ChatScreen = () => {
  const {navigate, goBack, state} = useRouting<{opportunity: Opportunity}>();

  const opportunity : Opportunity | undefined  = state?.opportunity;
  if (!opportunity) {
    throw "Creating a conversation without having an opportunity state is not allowed."
  }

  const { newMessage, currentConversation, messageHistory } = useConversation({ postProcessing: false })

  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messageHistory.data, newMessage.isLoading]);

  const handleInputChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(event.target.value);
    
    const textarea = event.target;
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleFormSubmit(event as any);
    }
  };

  const handleFormSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (input.trim()) {
      const messageToSend = input.trim();
      setInput(''); 
      
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      
      await newMessage.send(messageToSend);
    }
  };

  const handleStartConversation = async () => {
    const welcomeMessage = `✋`;
    await newMessage.send(welcomeMessage);
  };

  const hasMessages = messageHistory.data && messageHistory.data.length > 0;

  if (messageHistory.isPending || currentConversation.isPending) {
    return (
      <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100">
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center">
            <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mb-4"></div>
            <p className="text-gray-600 font-medium">Loading conversation...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100">
  <div className="sticky top-0 z-20 bg-white/80 backdrop-blur-sm border-b border-gray-200/50 px-6 py-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center space-x-4 flex-1 min-w-0">
            <button 
              onClick={() => navigate('/opportunities')} 
              className="flex-shrink-0 flex items-center justify-center w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors duration-200"
            >
              <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            
            <div className="min-w-0 max-w-full">
              <h1 className="text-lg font-bold text-gray-800 truncate" title={opportunity.name}>{opportunity.name}</h1>
              <p className="text-sm text-gray-500 truncate" title={opportunity.clientName}>{opportunity.clientName}</p>
            </div>
          </div>
          
          <button
            onClick={() => navigate('/opportunity-details', { state: { opportunity } })}
            className="flex-shrink-0 flex items-center space-x-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-full transition-all duration-200 hover:scale-105 text-sm font-medium"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>Details</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-4 my-auto h-full ">
        {!hasMessages && !newMessage.isLoading ? (
          <div className="flex-1 flex items-center justify-center h-full">
            <div className="text-center max-w-md mx-auto">
              <div className="w-20 h-20 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg">
                <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
              </div>
              
              <h3 className="text-xl font-bold text-gray-800 mb-2">
                Ready to explore this opportunity?
              </h3>
              
              <p className="text-gray-600 mb-6 leading-relaxed">
                Start a conversation with Lee AI to get insights, analysis, and strategic guidance for <span className="font-semibold text-indigo-600">"{opportunity.name}"</span>.
              </p>
              
              <button
                onClick={handleStartConversation}
                disabled={newMessage.isLoading}
                className="inline-flex items-center space-x-3 px-8 py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 hover:scale-105 font-medium shadow-lg"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                <span>Start Conversation with Lee</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {(messageHistory.data ?? []).map((message, idx) => {
              const messageKey = message.id;
              
              if (message.role === 'user') {
                return <UserMessage key={messageKey} content={message.content} />;
              } else if (message.role === 'error') {
                return <ErrorMessage key={messageKey} message={message.content} retryAction={() => {}} />;
              } else if (message.role === 'system') {
                return <SystemMessage key={messageKey} message={message.content} type={message.type} />;
              } else {
                return <AssistantMessage key={messageKey} content={message.content} buttons={message.buttons} onButtonClick={() => {}} />;
              }
            })}

            {newMessage.isLoading && (
              <div>
                {(() => {
                  if (newMessage.state === 'loading') {
                    return (
                      <div className="flex mb-6">
                        <div className="w-8 h-8 rounded-full overflow-hidden mr-3 shadow-md">
                          <img 
                            src={require('/assets/icon.png')} 
                            alt="Lee AI" 
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="w-8 h-8 rounded-full overflow-hidden mr-3 shadow-md">
                          <div className="w-full h-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                          </div>
                        </div>
                      </div>
                    );
                  } else if (newMessage.state === 'message') {
                    return <AssistantMessage loading content={newMessage.message} buttons={[]} onButtonClick={() => {}} />;
                  } else if (newMessage.state === 'error') {
                    return (
                      <ErrorMessage
                        message={newMessage.message}
                        retryAction={() => {}}
                      />
                    );
                  }
                  return null;
                })()}
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {(hasMessages || newMessage.isLoading) && (
        <div className="bg-white/80 backdrop-blur-sm border-t border-gray-200/50 p-6">
          <form onSubmit={handleFormSubmit} className="flex items-center space-x-4">
            <div className="flex-1 relative">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                placeholder="Ask me anything about this opportunity..."
                disabled={newMessage.isLoading || currentConversation.isPending}
                rows={1}
                className="w-full px-6 py-4 bg-gray-100 rounded-2xl border-0 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all duration-300 placeholder-gray-500 text-gray-800 pr-20 resize-none overflow-hidden min-h-[56px] max-h-[120px]"
                style={{ height: 'auto' }}
              />
              <button
                type="submit"
                disabled={newMessage.isLoading || currentConversation.isPending || !input.trim()}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 hover:scale-105 font-medium shadow-lg text-sm"
              >
                {newMessage.isLoading ? (
                  <div className="flex items-center space-x-1">
                    <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Sending</span>
                  </div>
                ) : (
                  'Send'
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ChatScreen;
