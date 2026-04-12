import React from 'react';
import { Button, BackButton } from '~Shared/UI';

interface CreateOpportunityHeaderProps {
  isWidget?: boolean;
  conversationActive: boolean;
  onFinish: () => void;
  onExit: () => void;
}

export const CreateOpportunityHeader = ({
  isWidget = false,
  conversationActive,
  onFinish,
  onExit
}: CreateOpportunityHeaderProps) => {
  return (
    <div className="sticky top-0 z-20 bg-white/80 backdrop-blur-sm border-b border-gray-200/50 px-4 py-3 animate-in slide-in-from-top-2">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center space-x-3 flex-1 min-w-0">
          <BackButton
            onClick={onExit}
            close={isWidget}
          />

          <div className="min-w-0 max-w-full">
            <div className="flex flex-col">
              <h1 className="text-base font-bold text-gray-900 truncate font-sans">
                Create Opportunity
              </h1>
              <p className="text-xs text-brand-gray font-medium truncate">
                Describe your opportunity in natural language
              </p>
            </div>
          </div>
        </div>

        {conversationActive && (
          <Button
            variant="primary"
            onClick={onFinish}
            label="Finish"
            size="sm"
            className="shadow-md"
          />
        )}
      </div>
    </div>
  );
};
