import React from 'react';

export const UserMessage = ({
  content,
  attachments,
  isVocal
}: {
  content?: string,
  attachments?: any[],
  isVocal?: boolean,
}) => {
  return (
    <div className="flex justify-end mb-4">
       <div className="bg-brand-indigo text-white rounded-[22px] px-4 py-2 flex flex-col items-start border border-white/10 animate-reveal-user max-w-[85%] w-fit shadow-sm">
          {attachments && attachments.length > 0 && (
            <div className="flex flex-wrap justify-start gap-2 mb-2">
              {attachments.map((att, i) => (
                <div key={i} className="flex items-center gap-2 bg-white/20 backdrop-blur-sm px-3 py-1.5 rounded-lg border border-white/10 text-xs text-left">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" /></svg>
                  <span>{att.name || 'Attachment'}</span>
                </div>
              ))}
            </div>
          )}
          {isVocal && (
            <div className="flex items-center gap-2 text-white/90 justify-start">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
              <span className="text-sm font-medium">Voice Message</span>
            </div>
          )}
          {content && <p className="text-sm leading-relaxed font-sans text-left whitespace-pre-wrap break-words">{content}</p>}
      </div>
    </div>
  );
};
