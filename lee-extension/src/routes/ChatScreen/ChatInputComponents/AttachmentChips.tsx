import React from 'react';

import type { PendingAttachment } from '~Shared/Attachments/types';

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

interface AttachmentChipsProps {
  attachments: PendingAttachment[];
  onRemove: (id: string) => void;
}

/** Chips for files pending attachment to the next message. */
export const AttachmentChips = ({ attachments, onRemove }: AttachmentChipsProps) => {
  if (attachments.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5 mb-2">
      {attachments.map((att) => (
        <div
          key={att.id}
          className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs text-gray-700 shadow-sm animate-in fade-in slide-in-from-bottom-1 duration-200"
        >
          <svg className="w-3.5 h-3.5 text-brand-indigo flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
          </svg>
          <span className="max-w-[160px] truncate font-medium" title={att.name}>{att.name}</span>
          <span className="text-gray-400 flex-shrink-0">{formatFileSize(att.size)}</span>
          <button
            type="button"
            onClick={() => onRemove(att.id)}
            className="text-gray-400 hover:text-red-500 transition-colors flex-shrink-0"
            title="Remove attachment"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
};
