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
    <div className="space-y-1.5 min-w-0">
      <p className="text-micro font-bold uppercase tracking-wider text-brand-gray flex items-center gap-1.5">
        {label}
      </p>
      <div className="text-sm font-medium text-gray-900 leading-snug break-words">
        {hasValue ? value : <span className="italic text-gray-400">{fallback}</span>}
      </div>
    </div>
  );
};

interface OpportunityDetailCardProps {
  opportunity: Opportunity;
}

export const OpportunityDetailCard: React.FC<OpportunityDetailCardProps> = ({ opportunity }) => {
  const isStandalone = !opportunity.salesforceOpportunityId;

  return (
    <div className="bg-white/50 backdrop-blur-sm rounded-3xl border border-gray-100 shadow-sm p-8 space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      {/* Header Info */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <p className="text-micro font-bold uppercase tracking-widest text-brand-indigo">Opportunity</p>
          {!isStandalone && (
            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[10px] font-bold text-blue-600 uppercase tracking-tight border border-blue-100/50">
              from Salesforce
            </span>
          )}
        </div>
        <h2 className="text-lg font-bold text-gray-900 leading-tight" title={opportunity.name}>
          {opportunity.name}
        </h2>
        <div className="flex items-center gap-2 text-gray-500">
          <Icons.Company className="w-4 h-4" />
          <p className="text-sm font-medium">{opportunity.clientName || 'No client specified'}</p>
        </div>
      </div>

      {/* Description / Summary */}
      {opportunity.description && (
        <div className="bg-brand-gray-light rounded-2xl p-5 border border-gray-100/50">
          <div className="flex items-center gap-2 mb-3">
            <svg className="w-3.5 h-3.5 text-brand-gray" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16m-7 6h7" /></svg>
            <p className="text-micro font-bold uppercase tracking-wider text-brand-gray">Summary</p>
          </div>
          <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line font-medium">
            {opportunity.description}
          </p>
        </div>
      )}

      {/* Primary Details Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-y-8 gap-x-6 pt-2 border-t border-gray-50">
        <InfoItem
          label="Status & Stage"
          value={opportunity.stage ? (
            <span className={`inline-flex items-center px-3 py-1 text-xs font-bold rounded-full border ${getStageColor(opportunity.stage)} uppercase tracking-tight`}>
              {opportunity.stage}
            </span>
          ) : undefined}
        />
        <InfoItem
          label="Business Type"
          value={opportunity.type ? (
            <span className={`inline-flex items-center px-3 py-1 text-xs font-bold rounded-full border ${getOpportunityTypeColor(opportunity.type)} uppercase tracking-tight`}>
              {opportunity.type}
            </span>
          ) : undefined}
        />
        <InfoItem
          label="Deal Value"
          value={<span className="text-base font-bold text-gray-900">{opportunity.amount !== undefined && opportunity.amount !== null ? formatCurrency(opportunity.amount) : 'N/A'}</span>}
        />
        <InfoItem
          label="Win Probability"
          value={
            <div className="flex items-center gap-2">
              <span className="font-bold text-gray-900">{formatPercentage(opportunity.probability)}</span>
              {opportunity.probability !== undefined && (
                <div className="flex-1 max-w-[60px] h-1.5 bg-gray-100 rounded-full overflow-hidden">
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
        <InfoItem
          label="Lead Source"
          value={opportunity.leadSource}
        />
      </div>

      {/* Secondary Metadata Section */}
      <div className="pt-8 border-t border-gray-50 grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 text-brand-gray" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            <h3 className="text-micro font-bold uppercase tracking-widest text-brand-gray">Audit & Tracking</h3>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <InfoItem
              label="Created"
              value={opportunity.creationDate ? formatDate(opportunity.creationDate) : undefined}
            />
            <InfoItem
              label="Ref ID"
              value={<span className="font-mono text-[10px] text-gray-400">#{opportunity.id.slice(-8).toUpperCase()}</span>}
            />
          </div>
        </div>

        {opportunity.documents && opportunity.documents.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 text-brand-gray" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
              <h3 className="text-micro font-bold uppercase tracking-widest text-brand-gray">Collateral</h3>
            </div>
            <div className="space-y-2">
              {opportunity.documents.slice(0, 2).map((doc: any, index: number) => (
                <div key={doc.id || `doc-${index}`} className="flex items-center gap-3 p-2 rounded-xl bg-white/30 border border-white/50">
                  <div className="w-7 h-7 rounded-lg bg-white flex items-center justify-center text-brand-gray shrink-0 border border-gray-100">
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg>
                  </div>
                  <p className="text-xs font-bold text-gray-700 truncate">{doc.name || doc.title || `Doc ${index + 1}`}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
