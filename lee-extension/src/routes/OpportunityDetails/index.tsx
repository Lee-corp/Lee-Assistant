import { useState } from 'react';
import { useRouting } from '~Shared/Context/RoutingContext';
import { type Opportunity } from '~Shared/Types';
import { Modal } from '~Shared/UI';
import { OpportunityDetailCard } from './subComponents/OpportunityDetailCard';
import { ReminderSection } from './subComponents/ReminderSection';
import { MeddicSection } from './subComponents/MeddicSection';
import { ModjoSection } from './subComponents/ModjoSection';
import { EmailContextSection } from './subComponents/EmailContextSection';
import { KnowledgeBaseSection } from './subComponents/KnowledgeBaseSection';
import { OpportunityEdit } from './subComponents/OpportunityEdit';
import { OpportunityDetailHeader } from './subComponents/OpportunityDetailHeader';
import { OpportunityDetailFallback } from './subComponents/OpportunityDetailFallback';
import { useOpportunityUpdate } from '~Shared/Hooks';
import { useRemindersContext } from '~Shared/Context';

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
  const opportunity = isWidget ? widgetOpportunity : state?.opportunity;

  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const isStandalone = !opportunity?.salesforceOpportunityId;

  const { reminders, dismiss, undismiss, dismissingIds } = useRemindersContext();
  const activeReminders = reminders.filter(
    (r) => !r.isDismissed && r.opportunityId === opportunity?.id
  );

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


  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 font-sans">
      <OpportunityDetailHeader
        opportunity={opportunity}
        isWidget={isWidget}
        isStandalone={isStandalone}
        onGoBack={handleGoBack}
        onEdit={() => setShowEditModal(true)}
        onDelete={() => setShowDeleteConfirm(true)}
      />

      <div className="flex-1 p-6 overflow-y-auto">
        <div className="max-w-4xl mx-auto space-y-4">
          <OpportunityDetailCard
            opportunity={opportunity}
          />

          <MeddicSection
            opportunity={opportunity}
          />

          <ModjoSection
            opportunity={opportunity}
          />

          <EmailContextSection
            opportunity={opportunity}
          />

          <KnowledgeBaseSection
            opportunity={opportunity}
          />

          <ReminderSection
            reminders={activeReminders}
            onDismiss={dismiss}
            onUndismiss={undismiss}
            dismissingIds={dismissingIds}
          />
        </div >
      </div >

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
    </div >
  );
};

export default OpportunityDetails;
