import React from 'react';

interface AttachmentButtonProps {
  disabled?: boolean;
  onClick?: () => void;
}

export const AttachmentButton = ({ disabled, onClick }: AttachmentButtonProps) => {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex-shrink-0 w-8 h-8 rounded-full bg-brand-gray-light hover:bg-gray-100 flex items-center justify-center transition-colors border border-gray-200 text-brand-gray mb-1"
      title="Attach files (or drag & drop)"
    >
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
      </svg>
    </button>
  );
};
