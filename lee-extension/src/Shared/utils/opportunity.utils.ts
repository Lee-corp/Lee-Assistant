export const formatDate = (date: Date | string) => {
  const d = new Date(date);
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

export const formatCurrency = (amount?: number) => {
  if (amount === undefined || amount === null) return 'Not specified';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
};

export const formatPercentage = (probability?: number) => {
  if (probability === undefined || probability === null) return 'Not specified';
  return `${probability}%`;
};

export const getOpportunityTypeColor = (type?: string) => {
  if (!type) return 'bg-brand-gray-light text-brand-gray border-gray-200/50';

  switch (type) {
    case 'New Customer':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200/50';
    case 'Existing Customer - Upgrade':
    case 'Upsell':
    case 'Expansion':
      return 'bg-blue-100 text-blue-800 border-blue-200/50';
    case 'Renewal':
      return 'bg-yellow-100 text-yellow-800 border-yellow-200/50';
    case 'Existing Customer - Downgrade':
    case 'Downsell':
      return 'bg-orange-100 text-orange-800 border-orange-200/50';
    default:
      return 'bg-purple-100 text-purple-800 border-purple-200/50';
  }
};

export const getStageColor = (stage?: string) => {
  if (!stage) return 'bg-brand-gray-light text-brand-gray border-gray-200/50';
  switch (stage.toLowerCase()) {
    case 'prospecting':
    case 'qualification':
      return 'bg-blue-100 text-blue-800 border-blue-200/50';
    case 'needs analysis':
    case 'value proposition':
      return 'bg-yellow-100 text-yellow-800 border-yellow-200/50';
    case 'proposal/price quote':
    case 'negotiation/review':
      return 'bg-orange-100 text-orange-800 border-orange-200/50';
    case 'closed won':
      return 'bg-brand-emerald/10 text-brand-emerald border-brand-emerald/20';
    case 'closed lost':
      return 'bg-brand-rose/10 text-brand-rose border-brand-rose/20';
    default:
      return 'bg-brand-gray-light text-brand-gray border-gray-200/50';
  }
};
export const getSalesforceUrl = (instanceUrl?: string | null, salesforceId?: string | null) => {
  if (!instanceUrl || !salesforceId) {
    return null;
  }
  return `${instanceUrl}/lightning/r/Opportunity/${salesforceId}/view`;
};
