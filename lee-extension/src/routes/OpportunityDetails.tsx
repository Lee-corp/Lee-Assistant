import React from 'react';
import { useUserContext } from '../Shared/Context/UserContext';
import { useRouting } from '~Shared/Context/RoutingContext';
import { Opportunity } from '~Shared/Types';

interface InfoItemProps {
  label: string;
  value?: React.ReactNode;
  fallback?: string;
}

const InfoItem: React.FC<InfoItemProps> = ({ label, value, fallback = 'Not specified' }) => {
  const hasValue = value !== undefined && value !== null && value !== '';
  return (
    <div className="space-y-1 min-w-0">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
      <div className="text-sm font-medium text-gray-900 leading-snug break-words">
        {hasValue ? value : <span className="italic text-gray-400">{fallback}</span>}
      </div>
    </div>
  );
};

const OpportunityDetails: React.FC = () => {
  const { state } = useRouting<{opportunity: Opportunity}>();
  const { goBack } = useRouting();
  const { user } = useUserContext();
  const { opportunity } = state || {};

  if (!opportunity) {
    return (
      <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 18.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-gray-800 mb-2">No Opportunity Data</h2>
            <p className="text-gray-600 mb-4">Unable to load opportunity details.</p>
            <button
              onClick={goBack}
              className="px-6 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-full hover:from-indigo-700 hover:to-purple-700 transition-all duration-200 hover:scale-105 font-medium"
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  const formatDate = (date: Date | string) => {
    const d = new Date(date);
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const formatCurrency = (amount?: number) => {
    if (!amount) return 'Not specified';
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  const formatPercentage = (probability?: number) => {
    if (probability === undefined || probability === null) return 'Not specified';
    return `${probability}%`;
  };

  const getOpportunityTypeColor = (type?: string) => {
    if (!type) return 'bg-gray-100 text-gray-800 border-gray-200';
    
    switch (type) {
      case 'New Customer':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'Existing Customer - Upgrade':
      case 'Upsell':
      case 'Expansion':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'Renewal':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'Existing Customer - Downgrade':
      case 'Downsell':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      default:
        return 'bg-purple-100 text-purple-800 border-purple-200';
    }
  };

  const getStageColor = (stage: string) => {
    switch (stage.toLowerCase()) {
      case 'prospecting':
      case 'qualification':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'needs analysis':
      case 'value proposition':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'proposal/price quote':
      case 'negotiation/review':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'closed won':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'closed lost':
        return 'bg-red-100 text-red-800 border-red-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  // Generate Salesforce opportunity URL
  const getSalesforceUrl = () => {
    if (!user?.SFInstanceUrl || !opportunity.salesforceOpportunityId) {
      return null;
    }
    return `${user.SFInstanceUrl}/lightning/r/Opportunity/${opportunity.salesforceOpportunityId}/view`;
  };

  const salesforceUrl = getSalesforceUrl();
  const canAccessSalesforce = Boolean(user?.SFInstanceUrl && opportunity.salesforceOpportunityId);

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="sticky top-0 z-20 bg-white/80 backdrop-blur-sm border-b border-gray-200/50 px-6 py-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center space-x-4 flex-1 min-w-0">
            <button 
              onClick={goBack} 
              className="flex-shrink-0 flex items-center justify-center w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors duration-200"
            >
              <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            
            <div className="min-w-0 max-w-full">
              <h1 className="text-xl font-bold text-gray-800 truncate" title="Opportunity Details">Details</h1>
            </div>
          </div>

          <div className="flex items-center space-x-3 flex-shrink-0">
            {canAccessSalesforce ? (
              <button
                onClick={() => window.open(salesforceUrl!, '_blank')}
                className="flex-shrink-0 flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-full hover:bg-blue-700 transition-all duration-200 hover:scale-105 text-sm font-medium shadow-lg min-w-0"
              >
                <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
                <span className="truncate">View in Salesforce</span>
              </button>
            ) : (
              <button
                disabled
                title={!user?.SFInstanceUrl ? "Salesforce connection required" : "Salesforce ID not available"}
                className="flex-shrink-0 flex items-center space-x-2 px-4 py-2 bg-gray-300 text-gray-500 rounded-full text-sm font-medium shadow-lg cursor-not-allowed min-w-0"
              >
                <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
                <span className="truncate">View in Salesforce</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 p-6 overflow-y-auto">
        <div className="max-w-5xl mx-auto space-y-6">
          <section className="bg-white/80 backdrop-blur-sm rounded-2xl border border-white/40 shadow-sm p-6 md:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-500">Opportunity</p>
                <h2 className="text-lg font-semibold text-gray-900 truncate" title={opportunity.name}>{opportunity.name}</h2>
                <p className="text-sm text-gray-600 truncate">{opportunity.clientName || 'No client specified'}</p>
              </div>
            </div>

            {opportunity.description && (
              <div className="bg-gray-50 border border-gray-100 rounded-xl p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Summary</p>
                <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">{opportunity.description}</p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <InfoItem
                label="Stage"
                value={
                  <span className={`inline-flex items-center px-3 py-1 text-xs font-medium rounded-full border ${getStageColor(opportunity.stage)}`}>
                    {opportunity.stage}
                  </span>
                }
              />
              <InfoItem
                label="Type"
                value={opportunity.type ? (
                  <span className={`inline-flex items-center px-3 py-1 text-xs font-medium rounded-full border ${getOpportunityTypeColor(opportunity.type)}`}>
                    {opportunity.type}
                  </span>
                ) : undefined}
              />
              <InfoItem
                label="Deal Value"
                value={opportunity.amount !== undefined && opportunity.amount !== null ? formatCurrency(opportunity.amount) : undefined}
              />
              <InfoItem
                label="Win Probability"
                value={opportunity.probability !== undefined && opportunity.probability !== null ? formatPercentage(opportunity.probability) : undefined}
              />
              <InfoItem
                label="Close Date"
                value={opportunity.closeDate ? formatDate(opportunity.closeDate) : undefined}
              />
              <InfoItem
                label="Created"
                value={opportunity.creationDate ? formatDate(opportunity.creationDate) : undefined}
              />
              <InfoItem
                label="Last Updated"
                value={opportunity.updatedAt ? formatDate(opportunity.updatedAt) : undefined}
              />
              <InfoItem
                label="Lead Source"
                value={opportunity.leadSource}
              />
              <InfoItem
                label="Opportunity ID"
                value={<span className="font-mono text-xs text-gray-700 break-all">{opportunity.id}</span>}
              />
              <InfoItem
                label="Salesforce ID"
                value={opportunity.salesforceOpportunityId ? (
                  <span className="font-mono text-xs text-gray-700 break-all">{opportunity.salesforceOpportunityId}</span>
                ) : undefined}
              />
            </div>
          </section>

          {opportunity.documents && opportunity.documents.length > 0 && (
            <section className="bg-white/80 backdrop-blur-sm rounded-2xl border border-white/40 shadow-sm p-6 md:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Documents</p>
                  <h3 className="text-base font-semibold text-gray-900">Supporting files</h3>
                </div>
                <span className="text-xs font-medium text-gray-500 bg-gray-100 rounded-full px-3 py-1">
                  {opportunity.documents.length} item{opportunity.documents.length > 1 ? 's' : ''}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {opportunity.documents.map((doc: any, index: number) => (
                  <div key={doc.id || `doc-${index}`} className="border border-gray-200 rounded-xl p-4 bg-gray-50/80 space-y-2">
                    <p className="text-sm font-medium text-gray-800 truncate">
                      {doc.name || doc.title || `Document ${index + 1}`}
                    </p>
                    {doc.description && (
                      <p className="text-xs text-gray-500 line-clamp-2">{doc.description}</p>
                    )}
                    <p className="text-xs text-gray-500">{doc.type || 'Document'}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

export default OpportunityDetails;
