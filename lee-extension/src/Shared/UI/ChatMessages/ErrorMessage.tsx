import React from 'react';

export const ErrorMessage = ({
  message,
  retryAction
}: { message: string, retryAction: () => void }) => {
  return (
    <div className="flex mb-4">
      <div className="w-8 h-8 rounded-full bg-brand-rose/10 flex items-center justify-center mr-3 shadow-sm border border-brand-rose/20">
        <svg className="w-4 h-4 text-brand-rose" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
        </svg>
      </div>
      <div className="max-w-[85%]">
        <div className="bg-white/50 backdrop-blur-sm border border-brand-rose/20 rounded-2xl rounded-tl-sm p-4 shadow-sm animate-reveal-top">
          <div className="mb-2">
            <p className="text-micro font-bold uppercase tracking-wider text-brand-rose">Error</p>
            <p className="text-gray-700 text-sm mt-1">{message}</p>
          </div>
          {retryAction && (
            <button
              onClick={retryAction}
              className="mt-2 px-3 py-1.5 bg-brand-rose/10 text-brand-rose text-xs font-bold uppercase tracking-tight rounded-full hover:bg-brand-rose/20 transition-all duration-200 flex items-center space-x-1 border border-brand-rose/20"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
