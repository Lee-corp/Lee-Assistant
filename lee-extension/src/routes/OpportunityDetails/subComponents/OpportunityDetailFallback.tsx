import React from 'react';
import { Button } from '~Shared/UI';

interface OpportunityDetailFallbackProps {
  onGoBack: () => void;
}

export const OpportunityDetailFallback: React.FC<OpportunityDetailFallbackProps> = ({ onGoBack }) => {
  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center space-y-4 animate-in fade-in zoom-in-95 duration-300">
          <div className="w-20 h-20 bg-brand-rose/10 rounded-full flex items-center justify-center mx-auto ring-8 ring-brand-rose/5">
            <svg className="w-10 h-10 text-brand-rose" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 18.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-gray-900">No Opportunity Data</h2>
            <p className="text-gray-500 max-w-xs mx-auto text-sm">We couldn't find the details for this opportunity. It might have been deleted or moved.</p>
          </div>
          <Button
            onClick={onGoBack}
            variant="primary"
            label="Go Back"
            className="mx-auto"
          />
        </div>
      </div>
    </div>
  );
};
