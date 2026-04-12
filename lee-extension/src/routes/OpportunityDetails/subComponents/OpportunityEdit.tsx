import React, { useRef } from 'react';
import { OpportunityForm, Modal } from '~Shared/UI';
import { type Opportunity, type UpdateOpportunityDto } from '~Shared/Types';
import { useOpportunityUpdate } from '~Shared/Hooks';

interface OpportunityEditProps {
  opportunity: Opportunity;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (updatedOpp: Opportunity) => void;
}

export const OpportunityEdit: React.FC<OpportunityEditProps> = ({ 
  opportunity, 
  isOpen, 
  onClose,
  onSuccess 
}) => {
  const formRef = useRef<{ submit: () => void }>(null);
  const { update, isUpdating } = useOpportunityUpdate(opportunity.id, {
    onUpdateSuccess: (updated) => {
      onSuccess?.(updated);
      onClose();
    }
  });

  const handleSubmit = (data: any) => {
    update(data as UpdateOpportunityDto);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Opportunity"
      type="edit"
      maxWidth="lg"
      confirmButtonText="Update Opportunity"
      dismissButtonText="Cancel"
      onConfirm={() => formRef.current?.submit()}
      isLoading={isUpdating}
    >
      <OpportunityForm
        ref={formRef}
        opportunity={opportunity}
        onSubmit={handleSubmit}
        onCancel={onClose}
        isLoading={isUpdating}
        showActions={false}
      />
    </Modal>
  );
};
