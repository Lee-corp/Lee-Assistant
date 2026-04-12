import React from 'react';

interface RecordingControlsProps {
  duration: number;
  onCancel: () => void;
  onStopAndTranscribe: () => void;
}

export const RecordingControls = ({ duration, onCancel }: { duration: number, onCancel: () => void }) => {
  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex items-center space-x-2 animate-in slide-in-from-right-4 fade-in duration-300">
      <button
        type="button"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onCancel(); }}
        className="w-8 h-8 rounded-full bg-white text-brand-rose border border-gray-200 hover:bg-brand-rose hover:text-white transition-all duration-200 flex items-center justify-center shadow-sm"
        title="Cancel"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>

      <div className="flex items-center space-x-2 px-3 py-1.5 bg-brand-rose/5 rounded-full border border-brand-rose/10">
        <div className="flex items-center gap-0.5 h-3">
          {[...Array(10)].map((_, i) => (
            <div
              key={i}
              className="w-0.5 bg-brand-rose rounded-full animate-vocal-wave"
              style={{
                height: `${[30, 70, 45, 90, 60, 80, 50, 95, 75, 45][i]}%`,
                animationDelay: `${i * 0.1}s`,
                transformOrigin: 'center'
              }}
            />
          ))}
        </div>
        <span className="text-[10px] font-bold text-brand-rose min-w-[28px]">
          {formatDuration(duration)}
        </span>
      </div>
    </div>
  );
};
