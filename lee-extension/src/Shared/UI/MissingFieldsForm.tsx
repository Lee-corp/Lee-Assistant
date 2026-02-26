import React, { useState } from 'react';
import { SalesForceOpportunityType } from '~Shared/Types';
import type { MissingFieldQuestion } from '~Shared/Types';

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

interface MissingFieldsFormProps {
  missingFields: MissingFieldQuestion[];
  onSubmit: (values: Record<string, any>) => void;
  isLoading?: boolean;
}

export const MissingFieldsForm = ({ missingFields, onSubmit, isLoading }: MissingFieldsFormProps) => {
  const [values, setValues] = useState<Record<string, any>>({});

  const handleChange = (field: string, value: any) => {
    setValues(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(values);
  };

  const renderInput = (item: MissingFieldQuestion) => {
    const { field } = item;

    if (field === 'stage') {
      return (
        <select
          value={values[field] || ''}
          onChange={(e) => handleChange(field, e.target.value)}
          required
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-sm"
        >
          <option value="">Select a stage...</option>
          {STAGES.map(stage => (
            <option key={stage} value={stage}>{stage}</option>
          ))}
        </select>
      );
    }

    if (field === 'closeDate') {
      return (
        <input
          type="date"
          value={values[field] || ''}
          onChange={(e) => handleChange(field, e.target.value)}
          required
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-sm"
        />
      );
    }

    if (field === 'amount') {
      return (
        <input
          type="number"
          min="0"
          step="0.01"
          value={values[field] || ''}
          onChange={(e) => handleChange(field, e.target.value ? parseFloat(e.target.value) : '')}
          placeholder="Enter amount in USD"
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-sm"
        />
      );
    }

    if (field === 'probability') {
      return (
        <input
          type="number"
          min="0"
          max="100"
          value={values[field] || ''}
          onChange={(e) => handleChange(field, e.target.value ? parseInt(e.target.value) : '')}
          placeholder="0-100"
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-sm"
        />
      );
    }

    if (field === 'type') {
      return (
        <select
          value={values[field] || ''}
          onChange={(e) => handleChange(field, e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-sm"
        >
          <option value="">Select a type...</option>
          {Object.values(SalesForceOpportunityType).map(type => (
            <option key={type} value={type}>{type}</option>
          ))}
        </select>
      );
    }

    return (
      <input
        type="text"
        value={values[field] || ''}
        onChange={(e) => handleChange(field, e.target.value)}
        required={field === 'name'}
        placeholder={`Enter ${field}...`}
        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-sm"
      />
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {missingFields.map((item) => (
        <div key={item.field}>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {item.question}
          </label>
          {renderInput(item)}
        </div>
      ))}
      <button
        type="submit"
        disabled={isLoading}
        className="w-full px-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 hover:scale-105 shadow-lg text-sm"
      >
        {isLoading ? 'Processing...' : 'Continue'}
      </button>
    </form>
  );
};
