import React, { useState, useRef, useEffect } from 'react';
import { useRouting } from '~Shared/Context/RoutingContext';
import { useConversation } from '~Shared/Hooks';
import type { FollowUpButton, Opportunity } from '~Shared/Types';

const UserMessage = ({
  content
}: { 
  content: string
}) => {
  return (
    <div className="flex justify-end mb-4">
      <div className="flex items-end space-x-3 max-w-[80%]">
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-3xl rounded-br-lg px-4 py-3 shadow-lg flex-1">
          <p className="text-sm leading-relaxed">{content}</p>
        </div>
        <div className="w-8 h-8 flex-shrink-0 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-full flex items-center justify-center shadow-md">
          <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        </div>
      </div>
    </div>
  );
};

export const ErrorMessage = ({
  message,
  retryAction
}: { message: string, retryAction: () => void }) => {
  return (
    <div className="flex mb-4">
      <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center mr-3 shadow-sm">
        <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
        </svg>
      </div>
      <div className="max-w-[85%]">
        <div className="bg-red-50 border-l-4 border-red-500 rounded-r-2xl p-4 shadow-sm">
          <div className="mb-2">
            <p className="text-red-800 text-sm font-medium">Error</p>
            <p className="text-red-700 text-sm">{message}</p>
          </div>
          {retryAction && (
            <button
              onClick={retryAction}
              className="mt-2 px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-full hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 transition-all duration-200 hover:scale-105 flex items-center space-x-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <span>Try Again</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const SystemMessage = ({
  message,
  type = 'info'
}: { message: string, type?: string }) => {

  const getBgColor = () => {
    switch (type) {
      case 'warning': return 'bg-yellow-50 border-yellow-500';
      case 'success': return 'bg-green-50 border-green-500';
      case 'info':
      default: return 'bg-blue-50 border-blue-500';
    }
  };

  const getIconColor = () => {
    switch (type) {
      case 'warning': return 'bg-yellow-100 text-yellow-600';
      case 'success': return 'bg-green-100 text-green-600';
      case 'info':
      default: return 'bg-blue-100 text-blue-600';
    }
  };

  const getIcon = () => {
    switch (type) {
      case 'warning': return (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
        </svg>
      );
      case 'success': return (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
      case 'info':
      default: return (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    }
  };

  return (
    <div className="flex mb-4">
      <div className={`w-10 h-10 ${getIconColor()} rounded-full flex items-center justify-center mr-3 shadow-sm`}>
        {getIcon()}
      </div>
      <div className="max-w-[85%]">
        <div className={`${getBgColor()} border-l-4 rounded-r-2xl p-4 shadow-sm`}>
          <p className="text-gray-700 text-sm">{message}</p>
        </div>
      </div>
    </div>
  );
};

interface AssistantMessageProps {
  /** show loading spinner and progress bar instead of full message */
  loading?: boolean,
  isWelcomeMessage?: boolean,
  content: string,
  buttons?: FollowUpButton[],
  // visualization?: Visualization[],
  onButtonClick: (c: string, l: string) => void,
  // onPostClick: (p: Post) => void,
  // onVisualizationUpdate?: (vis: Visualization) => void,
  // onSuggestedPromptClick?: (prompt: string) => void
}
export const AssistantMessage = ({
  loading = false,
  isWelcomeMessage,
  content,
  buttons,
  // visualization,
  onButtonClick,
  // onPostClick,
  // onVisualizationUpdate,
  // onSuggestedPromptClick
}: AssistantMessageProps) => {
  // State to track if we've enhanced visualizations
  // const [enhancedVisualization, setEnhancedVisualization] = useState<Visualization | null>(null);
  const [copied, setCopied] = useState(false);
  
  // Generate contextual follow-up prompts based on the assistant's message
  const getSuggestedPrompts = (assistantMessage: string): string[] => {
    const message = assistantMessage.toLowerCase();
    
    if (message.includes('trend') || message.includes('popular')) {
      return [
        'Show me data visualizations for this trend',
        'What are similar trending topics?',
        'Compare this trend across regions'
      ];
    } else if (message.includes('food') || message.includes('recipe') || message.includes('dish')) {
      return [
        'Find similar recipes and posts',
        'Show me nutritional trends for this dish',
        'What cuisines is this popular in?'
      ];
    } else if (message.includes('ingredient') || message.includes('dairy') || message.includes('protein')) {
      return [
        'Show ingredient popularity over time',
        'Find posts featuring this ingredient',
        'Compare with alternative ingredients'
      ];
    } else if (message.includes('region') || message.includes('location') || message.includes('country')) {
      return [
        'Compare trends between regions',
        'Show local food preferences',
        'What\'s unique to this area?'
      ];
    } else if (message.includes('health') || message.includes('nutrition') || message.includes('diet')) {
      return [
        'Show healthy alternatives',
        'Find low-calorie options',
        'What are the nutritional benefits?'
      ];
    } else {
      return [
        'Show me recent trending topics',
        'Visualize trend data over time',
        'Find related social media posts'
      ];
    }
  };

  const renderContent = (text: string) => {
    if (!text) {
      return null;
    }

    return text
      .split(/\n{2,}/)
      .map(block => block.trim())
      .filter(Boolean)
      .map((block, blockIndex) => {
        const lines = block.split('\n');
        const trimmedLines = lines.map((line) => line.trim());
        const listCandidates = trimmedLines.filter(Boolean);
        const isList = listCandidates.length > 0 && listCandidates.every((line) => /^[-*•]/.test(line));

        if (isList) {
          return (
            <ul key={`assistant-block-${blockIndex}`} className="list-disc list-inside space-y-1 mb-4 last:mb-0">
              {trimmedLines.map((line, lineIndex) => (
                <li key={`assistant-block-${blockIndex}-item-${lineIndex}`}>
                  {line.replace(/^[-*•]\s*/, '')}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={`assistant-block-${blockIndex}`} className="mb-4 last:mb-0">
            {lines.map((line, lineIndex) => (
              <React.Fragment key={`assistant-block-${blockIndex}-line-${lineIndex}`}>
                {line}
                {lineIndex < lines.length - 1 && <br />}
              </React.Fragment>
            ))}
          </p>
        );
      });
  };

  return (
    <div className="flex mb-4">
      <div className="w-8 h-8 rounded-full overflow-hidden mr-3 shadow-md">
        {loading ? (
          <div className="w-full h-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
          </div>
        ) : (
          <img 
            src={require('/assets/icon.png')} 
            alt="Lee AI" 
            className="w-full h-full object-cover"
          />
        )}
      </div>
      <div className="w-full max-w-[85%]">
        <div className="bg-white rounded-3xl rounded-tl-lg shadow-lg border border-gray-100 overflow-hidden">
          <div className="p-4">
            <div className="prose max-w-none">
              <style>{`
                .prose-formatted {
                  font-size: 14px;
                  line-height: 1.6;
                  color: #374151;
                  white-space: pre-line;
                }
                .prose-formatted h1, .prose-formatted h2, .prose-formatted h3 {
                  color: #111827;
                  font-weight: 600;
                  margin-top: 1.5em;
                  margin-bottom: 0.75em;
                }
                .prose-formatted h1 { font-size: 1.4em; }
                .prose-formatted h2 { font-size: 1.25em; }
                .prose-formatted h3 { font-size: 1.1em; }
                .prose-formatted p {
                  margin-bottom: 1.25em;
                }
                .prose-formatted ul, .prose-formatted ol {
                  margin: 1em 0;
                  padding-left: 1.5em;
                }
                .prose-formatted li {
                  margin-bottom: 0.5em;
                  line-height: 1.6;
                }
                .prose-formatted strong {
                  color: #111827;
                  font-weight: 600;
                }
                .prose-formatted code {
                  background: rgba(99, 102, 241, 0.1);
                  color: #6366f1;
                  padding: 0.2em 0.4em;
                  border-radius: 4px;
                  font-size: 0.9em;
                }
                .prose-formatted blockquote {
                  border-left: 3px solid #6366f1;
                  padding-left: 1em;
                  margin: 1.5em 0;
                  color: #4b5563;
                  font-style: italic;
                }
              `}</style>
              <div className="prose-formatted">
                {renderContent(content)}
              </div>
            </div>
          </div>
          
          {loading && (
            <div className="h-1 w-full bg-gray-100">
              <div className="h-1 bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full animate-pulse" style={{width: '60%'}}></div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};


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
                          <div className="w-full h-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                          </div>
                        </div>
                        <div className="bg-white rounded-3xl shadow-lg p-4 max-w-[85%] border border-gray-100">
                          <div className="flex items-center space-x-2">
                            <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                            <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '200ms' }}></div>
                            <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '400ms' }}></div>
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
