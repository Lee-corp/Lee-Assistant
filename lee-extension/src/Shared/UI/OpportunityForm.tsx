import React, { useState, useImperativeHandle, forwardRef } from 'react';
import type { CreateOpportunityDto, Opportunity, UpdateOpportunityDto } from '~Shared/Types';
import { SalesForceOpportunityType } from '~Shared/Types';
import { Input, Button, DropDown, DatePicker } from '~Shared/UI';

const STAGES = [
  'Prospecting',
  'Qualification',
  'Needs Analysis',
  'Value Proposition',
  'Id. Decision Makers',
  'Perception Analysis',
  'Proposal/Price Quote',
  'Negotiation/Review',
  'Closed Won',
  'Closed Lost',
];

interface OpportunityFormProps {
  opportunity?: Opportunity;
  onSubmit: (data: CreateOpportunityDto | UpdateOpportunityDto) => void;
  onCancel: () => void;
  isLoading?: boolean;
  showActions?: boolean;
}

export const OpportunityForm = forwardRef<{ submit: () => void }, OpportunityFormProps>(({
  opportunity,
  onSubmit,
  onCancel,
  isLoading = false,
  showActions = true,
}, ref) => {
  const isEditing = !!opportunity;

  const [formData, setFormData] = useState<CreateOpportunityDto>({
    name: opportunity?.name || '',
    description: opportunity?.description || '',
    stage: opportunity?.stage || 'Prospecting',
    clientName: opportunity?.clientName || '',
    closeDate: opportunity?.closeDate
      ? new Date(opportunity.closeDate).toISOString().split('T')[0]
      : new Date().toISOString().split('T')[0],
    amount: opportunity?.amount,
    type: opportunity?.type,
    probability: opportunity?.probability,
    leadSource: opportunity?.leadSource || '',
  });

  useImperativeHandle(ref, () => ({
    submit: () => {
      onSubmit(formData);
    }
  }));

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'number' ? (value === '' ? undefined : Number(value)) : value,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Input
          label="Opportunity Name"
          name="name"
          value={formData.name}
          onChange={handleChange}
          required
          placeholder="Enter opportunity name"
        />

        <Input
          label="Client / Company"
          name="clientName"
          value={formData.clientName}
          onChange={handleChange}
          placeholder="Client or company name"
        />

        <div className="flex flex-col space-y-1.5">
          <label className="text-micro font-bold uppercase tracking-wider text-brand-gray ml-4">
            Stage
          </label>
          <DropDown
            options={STAGES.map(s => ({ value: s, label: s }))}
            value={formData.stage}
            onChange={(val) => setFormData(prev => ({ ...prev, stage: val }))}
            className="w-full"
          />
        </div>

        <DatePicker
          label="Expected Close Date"
          value={typeof formData.closeDate === 'string' ? formData.closeDate : ''}
          onChange={(val) => setFormData(prev => ({ ...prev, closeDate: val }))}
        />

        <Input
          label="Deal Value ($)"
          type="number"
          name="amount"
          value={formData.amount ?? ''}
          onChange={handleChange}
          min="0"
          step="0.01"
          placeholder="0.00"
        />

        <Input
          label="Probability (%)"
          type="number"
          name="probability"
          value={formData.probability ?? ''}
          onChange={handleChange}
          min="0"
          max="100"
          placeholder="0"
        />

        <div className="flex flex-col space-y-1.5">
          <label className="text-micro font-bold uppercase tracking-wider text-brand-gray ml-4">
            Business Type
          </label>
          <DropDown
            options={Object.values(SalesForceOpportunityType).map(t => ({ value: t, label: t }))}
            value={formData.type || ''}
            onChange={(val) => setFormData(prev => ({ ...prev, type: val as SalesForceOpportunityType }))}
            placeholder="Select type..."
            className="w-full"
          />
        </div>

        <Input
          label="Lead Source"
          name="leadSource"
          value={formData.leadSource}
          onChange={handleChange}
          placeholder="Where did this lead come from?"
        />
      </div>

      <Input
        label="Description"
        name="description"
        value={formData.description}
        onChange={handleChange as any}
        long={true}
        placeholder="Enter opportunity description..."
        containerClassName="md:col-span-2"
        rows={3}
      />

      {showActions && (
        <div className="flex justify-end gap-3 pt-4">
          <Button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            variant="secondary"
            label="Cancel"
          />
          <Button
            type="submit"
            loading={isLoading}
            variant="primary"
            label={isEditing ? 'Update Opportunity' : 'Create Opportunity'}
          />
        </div>
      )}
    </form>
  );
});

OpportunityForm.displayName = 'OpportunityForm';
