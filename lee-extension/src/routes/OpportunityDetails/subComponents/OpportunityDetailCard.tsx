import React from 'react';
import { type Opportunity } from '~Shared/Types';
import {
  formatDate,
  formatCurrency,
  formatPercentage,
  getOpportunityTypeColor,
  getStageColor
} from '~Shared/utils/opportunity.utils';
import { Icons } from '~Shared/UI';

interface InfoItemProps {
  label: string;
  value?: React.ReactNode;
  fallback?: string;
}

export const InfoItem: React.FC<InfoItemProps> = ({ label, value, fallback = 'Not specified' }) => {
  const hasValue = value !== undefined && value !== null && value !== '';
  return (
    <div className="space-y-0.5 min-w-0">
      <p className="text-[8px] font-bold uppercase tracking-wider text-brand-gray/60 flex items-center gap-1">
        {label}
      </p>
      <div className="text-[11px] font-bold text-gray-900 leading-tight break-words">
        {hasValue ? value : <span className="italic text-gray-300">{fallback}</span>}
      </div>
    </div>
  );
};

interface OpportunityDetailCardProps {
  opportunity: Opportunity;
}

export const OpportunityDetailCard: React.FC<OpportunityDetailCardProps> = ({
  opportunity,
}) => {
  const isStandalone = !opportunity.salesforceOpportunityId;

  return (
    <div className="bg-white/50 backdrop-blur-sm rounded-xl border border-gray-100 shadow-sm p-4 space-y-3 animate-in fade-in slide-in-from-bottom-1 duration-400">

      <div className="space-y-0.5">
        <div className="flex items-center gap-1.5">
          <p className="text-[8px] font-bold uppercase tracking-widest text-brand-indigo/80">Opportunity</p>
          {!isStandalone && (
            <span className="px-1 py-0.5 rounded bg-blue-50 text-[7px] font-bold text-blue-600 uppercase tracking-tighter border border-blue-100/50">
              from salesforce
            </span>
          )}
        </div>
        <h2 className="text-[13px] font-bold text-gray-900 leading-tight" title={opportunity.name}>
          {opportunity.name}
        </h2>
        <div className="flex items-center gap-1 text-gray-500">
          <Icons.Company className="w-2.5 h-2.5 opacity-60" />
          <p className="text-[10px] font-medium">{opportunity.clientName || 'No client specified'}</p>
        </div>
      </div>

      {opportunity.description && (
        <div className="bg-brand-gray-light/50 rounded-lg p-2.5 border border-gray-100/20">
          <p className="text-[10px] text-gray-600 leading-snug line-clamp-2 font-medium">
            {opportunity.description}
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-y-2.5 gap-x-4 pt-0.5 border-t border-gray-50/50">
        <InfoItem
          label="Stage"
          value={opportunity.stage ? (
            <span className={`inline-flex items-center px-1.5 py-0.5 text-[8px] font-bold rounded border ${getStageColor(opportunity.stage)} uppercase tracking-tighter`}>
              {opportunity.stage}
            </span>
          ) : undefined}
        />
        <InfoItem
          label="Type"
          value={opportunity.type ? (
            <span className={`inline-flex items-center px-1.5 py-0.5 text-[8px] font-bold rounded border ${getOpportunityTypeColor(opportunity.type)} uppercase tracking-tighter`}>
              {opportunity.type}
            </span>
          ) : undefined}
        />
        <InfoItem
          label="Value"
          value={<span className="text-[11px] font-bold text-gray-900">{opportunity.amount !== undefined && opportunity.amount !== null ? formatCurrency(opportunity.amount) : 'N/A'}</span>}
        />
        <InfoItem
          label="Win %"
          value={
            <div className="flex items-center gap-1">
              <span className="text-[11px] font-bold text-gray-900">{formatPercentage(opportunity.probability)}</span>
              {opportunity.probability !== undefined && (
                <div className="flex-1 max-w-[30px] h-0.5 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-brand-indigo rounded-full" style={{ width: `${opportunity.probability}%` }} />
                </div>
              )}
            </div>
          }
        />
        <InfoItem
          label="Expected Close"
          value={opportunity.closeDate ? formatDate(opportunity.closeDate) : undefined}
        />
      </div>

      <div className="pt-2.5 border-t border-gray-50/50 flex flex-wrap gap-x-6 gap-y-2">
        <div className="flex items-center gap-3">
          <InfoItem
            label="Created"
            value={opportunity.creationDate ? formatDate(opportunity.creationDate) : undefined}
          />
        </div>
      </div>
    </div>
  );
};
