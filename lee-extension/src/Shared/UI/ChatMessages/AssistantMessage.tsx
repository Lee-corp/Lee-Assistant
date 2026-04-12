import React from 'react';
import Markdown from 'markdown-to-jsx';
import type { FollowUpButton } from '~Shared/Types';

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
  content = "",
  buttons,
  onButtonClick,
}: AssistantMessageProps) => {

  if (!content && !loading) return null;

  return (
    <div className="flex mb-4">
      <div className="w-8 h-8 rounded-full overflow-hidden mr-3 shadow-sm border border-gray-100 flex-shrink-0">
        <img
          src={require('/assets/icon.png')}
          alt="Lee AI"
          className="w-full h-full object-cover"
        />
      </div>
      <div className="w-full max-w-[85%] min-w-0">
        <div className="overflow-hidden">
          {loading ? (
             <div className="pt-2 flex items-center animate-in fade-in duration-300">
                 <div className="w-5 h-5 border-2 border-brand-indigo border-t-transparent rounded-full animate-spin" />
             </div>
          ) : (
             <div className="pt-1.5 relative animate-reveal-top">
               {typeof content === 'string' && content.trim() && (
                 <div className="font-sans text-sm text-gray-800 break-words prose prose-sm max-w-none prose-p:leading-relaxed prose-p:mt-0 prose-pre:bg-gray-50 prose-pre:text-gray-800 prose-pre:border prose-pre:border-gray-200 prose-pre:rounded-xl">
                    <Markdown>
                      {content}
                    </Markdown>
                 </div>
               )}
             </div>
          )}
        </div>
      </div>
    </div>
  );
};
