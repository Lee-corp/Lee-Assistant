import React from 'react';

interface VoiceRecordButtonProps {
  disabled?: boolean;
  isActive?: boolean;
  onClick: () => void;
}

export const VoiceRecordButton = ({ disabled, isActive, onClick }: VoiceRecordButtonProps) => {
  return (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); onClick(); }}
      disabled={disabled}
      className={`w-9 h-9 rounded-xl focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 shadow-sm flex items-center justify-center border ${isActive ? 'bg-brand-rose text-white border-brand-rose animate-pulse scale-110' : 'bg-brand-indigo/10 text-brand-indigo border-brand-indigo/20 hover:bg-brand-indigo/20'}`}
      title={isActive ? "Stop recording" : "Record voice message"}
    >
      {isActive ? (
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
          <rect x="6" y="6" width="12" height="12" rx="2" />
        </svg>
      ) : (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
        </svg>
      )}
    </button>
  );
};
