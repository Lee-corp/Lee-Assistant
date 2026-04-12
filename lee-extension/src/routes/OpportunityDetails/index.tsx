import { useState } from 'react';
import { useUserContext } from '../../Shared/Context/UserContext';
import { useRouting } from '~Shared/Context/RoutingContext';
import { type Opportunity } from '~Shared/Types';
import { Modal } from '~Shared/UI';
import { getSalesforceUrl } from '~Shared/utils/opportunity.utils';
import { OpportunityDetailCard } from './subComponents/OpportunityDetailCard';
import { OpportunityEdit } from './subComponents/OpportunityEdit';
import { OpportunityDetailHeader } from './subComponents/OpportunityDetailHeader';
import { OpportunityDetailFallback } from './subComponents/OpportunityDetailFallback';
import { useOpportunityUpdate } from '~Shared/Hooks';

const OpportunityDetails = ({
  isWidget = false,
  widgetOpportunity,
  onCloseWidget
}: {
  isWidget?: boolean,
  widgetOpportunity?: Opportunity,
  onCloseWidget?: () => void
}) => {
  const { state, goBack, navigate } = useRouting<{ opportunity: Opportunity }>();
  const { user } = useUserContext();
  const opportunity = isWidget ? widgetOpportunity : state?.opportunity;

  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const isStandalone = !opportunity?.salesforceOpportunityId;

  const { delete: deleteOpp, isDeleting } = useOpportunityUpdate(opportunity?.id || '', {
    onDeleteSuccess: () => {
      if (isWidget && onCloseWidget) {
        onCloseWidget();
      } else {
        navigate('/opportunities');
      }
    },
  });

  const handleGoBack = () => {
    if (isWidget && onCloseWidget) {
      onCloseWidget();
    } else {
      goBack();
    }
  };

  if (!opportunity) {
    return <OpportunityDetailFallback onGoBack={handleGoBack} />;
  }

  const salesforceUrl = getSalesforceUrl(user?.SFInstanceUrl, opportunity.salesforceOpportunityId);
  const canAccessSalesforce = Boolean(user?.SFInstanceUrl && opportunity.salesforceOpportunityId);

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 font-sans">
      <OpportunityDetailHeader
        opportunity={opportunity}
        isWidget={isWidget}
        isStandalone={isStandalone}
        canAccessSalesforce={canAccessSalesforce}
        salesforceUrl={salesforceUrl}
        onGoBack={handleGoBack}
        onEdit={() => setShowEditModal(true)}
        onDelete={() => setShowDeleteConfirm(true)}
      />

      <div className="flex-1 p-6 overflow-y-auto">
        <div className="max-w-4xl mx-auto">
          <OpportunityDetailCard opportunity={opportunity} />
        </div>
      </div>

      <OpportunityEdit
        opportunity={opportunity}
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        onSuccess={(updated) => {
          navigate('/opportunity-details', { state: { opportunity: updated } });
        }}
      />

      <Modal
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        type="danger"
        title="Delete Opportunity?"
        description={`You are about to delete "${opportunity.name}". This action is permanent and cannot be reversed.`}
        confirmButtonText="Delete"
        dismissButtonText="Keep"
        onConfirm={() => deleteOpp()}
        isLoading={isDeleting}
      />
    </div>
  );
};

export default OpportunityDetails;
