import React from 'react';
import { type Opportunity } from '~Shared/Types';
import { BackButton, Button, Icons } from '~Shared/UI';
import { useUserContext } from '~Shared/Context/UserContext';
import { getSalesforceUrl } from '~Shared/utils/opportunity.utils';

interface OpportunityDetailHeaderProps {
  opportunity: Opportunity;
  isWidget: boolean;
  isStandalone: boolean;
  onGoBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export const OpportunityDetailHeader: React.FC<OpportunityDetailHeaderProps> = ({
  opportunity,
  isWidget,
  isStandalone,
  onGoBack,
  onEdit,
  onDelete,
}) => {
  const { isConnectedToSF, SFInstanceUrl } = useUserContext();
  const salesforceUrl = getSalesforceUrl(SFInstanceUrl, opportunity.salesforceOpportunityId);
  const canAccessSalesforce = isConnectedToSF && !!opportunity.salesforceOpportunityId;

  return (
    <div className="sticky top-0 z-20 bg-white/80 backdrop-blur-sm border-b border-gray-200/50 px-4 py-3 shadow-sm/5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center space-x-3 flex-1 min-w-0">
          <BackButton
            onClick={onGoBack}
            close={isWidget}
          />
          <div className="min-w-0 flex flex-col">
            <h1 className="text-base font-bold text-gray-900 truncate select-none leading-tight">Details</h1>
          </div>
        </div>

        <div className="flex items-center space-x-2 flex-shrink-0">
          {isStandalone ? (
            <>
              <Button
                variant="secondary"
                onClick={onEdit}
                icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>}
                label="Edit"
                responsiveLabel
              />
              <Button
                variant="danger"
                onClick={onDelete}
                icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>}
                label="Delete"
                responsiveLabel
              />
            </>
          ) : (
            <Button
              variant="salesforce-outlined"
              disabled={!canAccessSalesforce}
              onClick={canAccessSalesforce ? () => window.open(salesforceUrl!, '_blank') : undefined}
              icon={<Icons.Salesforce className="w-4 h-4" />}
              label={canAccessSalesforce ? "View in Salesforce" : "Link not available"}
              responsiveLabel
            />
          )}
        </div>
      </div>
    </div>
  );
};
