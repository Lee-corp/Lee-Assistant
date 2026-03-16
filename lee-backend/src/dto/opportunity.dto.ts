import { OpportunitySortField, SortOrder } from '../modules/opportunities/opportunity.service';
import { SalesForceOpportunityType } from '../types/salesforce.types';

export class CreateOpportunityDto {
  name: string;
  description?: string;
  stage: string;
  clientName?: string;
  closeDate: Date;
  amount?: number;
  type?: SalesForceOpportunityType;
  probability?: number;
  leadSource?: string;
}

export class UpdateOpportunityDto {
  name?: string;
  description?: string;
  stage?: string;
  clientName?: string;
  closeDate?: Date;
  amount?: number;
  type?: SalesForceOpportunityType;
  probability?: number;
  leadSource?: string;
}

export interface GetOpportunitiesQuery {
  cursor?: string;
  limit?: number;
  search?: string;
  onlyMine?: boolean;
  onlyClosed?: boolean;
  onlyOpen?: boolean;
  onlyWon?: boolean;
  onlyDiscussed?: boolean;
  sortBy?: OpportunitySortField;
  sortOrder?: SortOrder;
}

export interface PaginatedOpportunitiesResponse<T> {
  data: T[];
  nextCursor: string | null;
  hasMore: boolean;
  total: number;
}

export class AiExtractDto {
  description: string;
}

export class AiConversationalExtractDto {
  messages: Array<{ role: string; content: string }>;
}

export class AiCompileDto {
  fields: Record<string, any>;
}

export class AiChangesDto {
  currentFields: Record<string, any>;
  changeDescription: string;
}
