import React from 'react';

type Mode = 'discuss' | 'todo';

interface ModeButtonProps {
  disabled?: boolean;
  onClick?: () => void;
  mode?: Mode;
}

export const ModeButton = ({ disabled, onClick, mode = 'discuss' }: ModeButtonProps) => {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-colors border mb-1 ${
        mode === 'todo'
          ? 'bg-orange-50 border-orange-300 text-orange-600 hover:bg-orange-100'
          : 'bg-brand-gray-light hover:bg-gray-100 border-gray-200 text-brand-gray'
      }`}
      title={mode === 'todo' ? 'Switch to Discuss mode' : 'Switch to Todo mode'}
    >
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    </button>
  );
};
