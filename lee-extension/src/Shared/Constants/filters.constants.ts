import { filterLabels, type AllFilters, type AppliedFilters, type OpportunityQuery } from "~Shared/Api";

export const DEFAULT_FILTER: OpportunityQuery = {
  filters: (Object.keys(filterLabels) as AllFilters[]).filter(key => key !== 'all').reduce((acc, key) => ({
    ...acc,
    [key]: false,
  }), {} as AppliedFilters),
  sort: {
    sortBy: 'creationDate',
    sortOrder: 'DESC',
  },
  limit: 20,
};

