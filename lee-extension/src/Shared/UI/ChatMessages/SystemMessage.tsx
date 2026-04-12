import React from 'react';

export const SystemMessage = ({
  message,
  type = 'info'
}: { message: string, type?: string }) => {
  return (
    <div className="flex mb-4">
      <div className="w-8 h-8 rounded-full bg-brand-gray-light flex items-center justify-center mr-3 shadow-sm border border-gray-200">
        <svg className="w-4 h-4 text-brand-gray" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </div>
      <div className="max-w-[85%]">
        <div className="bg-white/50 backdrop-blur-sm border border-gray-100 rounded-2xl rounded-tl-sm p-4 shadow-sm animate-reveal-top">
          <p className="text-gray-600 text-sm">{message}</p>
        </div>
      </div>
    </div>
  );
};
