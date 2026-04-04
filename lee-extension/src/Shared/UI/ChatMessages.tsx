import React, { useState } from 'react';
import type { FollowUpButton } from '~Shared/Types';
import type { ConfirmationOption } from '~Shared/Api/chat.api';

export const UserMessage = ({
  content,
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

export const SystemMessage = ({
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
  loading?: boolean,
  isWelcomeMessage?: boolean,
  content: string,
  buttons?: FollowUpButton[],
  onButtonClick?: (c: string, l: string) => void,
}
export const AssistantMessage = ({
  loading = false,
  isWelcomeMessage,
  content,
  buttons,
  onButtonClick,
}: AssistantMessageProps) => {
  const [copied, setCopied] = useState(false);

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
        <img
          src={require('/assets/icon.png')}
          alt="Lee AI"
          className="w-full h-full object-cover"
        />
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
        </div>
      </div>
    </div>
  );
};

// --- Confirmation Message (accordion style, per-option approve/reject) ---

interface ConfirmationMessageProps {
  options: ConfirmationOption[];
  onResolve: (decisions: Record<string, boolean>) => void;
  isLoading: boolean;
  resolved?: Record<string, boolean>;
}

export const ConfirmationMessage = ({
  options,
  onResolve,
  isLoading,
  resolved,
}: ConfirmationMessageProps) => {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const [decisions, setDecisions] = useState<Record<string, boolean>>({});

  const allDecided = options.every((opt) => opt.tool_call_id in decisions);
  const isResolved = !!resolved;

  const handleDecision = (toolCallId: string, approved: boolean) => {
    setDecisions((prev) => ({ ...prev, [toolCallId]: approved }));
  };

  const handleSubmit = () => {
    if (allDecided) onResolve(decisions);
  };

  return (
    <div className="flex mb-4">
      <div className="w-8 h-8 rounded-full overflow-hidden mr-3 shadow-md flex-shrink-0">
        <img
          src={require('/assets/icon.png')}
          alt="Lee AI"
          className="w-full h-full object-cover"
        />
      </div>
      <div className="w-full max-w-[85%]">
        <div className="bg-white rounded-3xl rounded-tl-lg shadow-lg border border-gray-100 overflow-hidden">
          <div className="p-4">
            <p className="text-sm font-medium text-gray-700 mb-3">
              The assistant would like to perform the following action{options.length > 1 ? 's' : ''}:
            </p>

            <div className="space-y-2">
              {options.map((option, index) => {
                const isExpanded = expandedIndex === index;
                const decision = isResolved
                  ? resolved[option.tool_call_id]
                  : decisions[option.tool_call_id];
                const hasDecision = isResolved
                  ? option.tool_call_id in resolved
                  : option.tool_call_id in decisions;

                return (
                  <div
                    key={option.tool_call_id}
                    className={`border rounded-xl overflow-hidden transition-colors ${
                      hasDecision
                        ? decision
                          ? 'border-green-200 bg-green-50/30'
                          : 'border-red-200 bg-red-50/30'
                        : 'border-gray-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedIndex(isExpanded ? null : index)}
                      className="w-full flex items-center justify-between px-4 py-3 bg-gray-50/80 hover:bg-gray-100 transition-colors text-left"
                    >
                      <div className="flex items-center gap-2">
                        {hasDecision && (
                          decision ? (
                            <svg className="w-4 h-4 text-green-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                          ) : (
                            <svg className="w-4 h-4 text-red-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          )
                        )}
                        <span className="text-sm font-semibold text-gray-800">{option.title}</span>
                      </div>
                      <svg
                        className={`w-4 h-4 text-gray-500 transition-transform duration-200 flex-shrink-0 ${isExpanded ? 'rotate-180' : ''}`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                    {isExpanded && (
                      <div className="px-4 py-3 border-t border-gray-100">
                        <p className="text-sm text-gray-600 mb-3">{option.description}</p>
                        {!isResolved && (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleDecision(option.tool_call_id, true)}
                              className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-full transition-all duration-200 ${
                                decisions[option.tool_call_id] === true
                                  ? 'bg-green-600 text-white shadow-md'
                                  : 'bg-green-50 text-green-700 border border-green-200 hover:bg-green-100'
                              }`}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDecision(option.tool_call_id, false)}
                              className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-full transition-all duration-200 ${
                                decisions[option.tool_call_id] === false
                                  ? 'bg-red-600 text-white shadow-md'
                                  : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                              }`}
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Submit button — only when all options have been decided */}
            {!isResolved && (
              <div className="mt-4">
                <button
                  onClick={handleSubmit}
                  disabled={!allDecided || isLoading}
                  className="w-full px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all duration-200 hover:scale-105 shadow-md text-sm disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  {isLoading ? (
                    <span className="flex items-center justify-center gap-2">
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Processing...
                    </span>
                  ) : !allDecided
                    ? `Decide on all actions (${Object.keys(decisions).length}/${options.length})`
                    : 'Confirm Decisions'
                  }
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
