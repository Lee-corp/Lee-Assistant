import React, { useState } from 'react';
import type { FollowUpButton } from '~Shared/Types';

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

  const hasActionOnly = /```json\s*[\s\S]*?\s*```/.test(content) && !content.replace(/```json\s*[\s\S]*?\s*```/g, '').trim();

  const renderContent = (text: string) => {
    if (!text) {
      return null;
    }

    // Strip out any json blocks
    const cleanText = text.replace(/```json\s*[\s\S]*?\s*```/g, '').trim();
    if (!cleanText) return null;

    return cleanText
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
                {hasActionOnly ? (
                  <div className="flex items-center gap-2 py-0.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-200 text-indigo-700 shadow-sm">
                      <svg className="w-3.5 h-3.5 text-indigo-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                      Action triggered
                    </span>
                  </div>
                ) : (
                  renderContent(content)
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
