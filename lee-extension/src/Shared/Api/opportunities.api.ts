import type { Opportunity } from "~Shared/Types";
import { client } from "./client.api";

export interface OpportunityFilters {
  onlyClosed?: boolean;
  onlyOpen?: boolean;
  onlyWon?: boolean;
  onlyDiscussed?: boolean;
  sortBy?: 'closeDate' | 'creationDate' | 'amount' | 'probability' | 'name' | 'stage';
  sortOrder?: 'ASC' | 'DESC';
}

export const getOpportunities = async (filters?: OpportunityFilters): Promise<Opportunity[]> => {
  const params = new URLSearchParams();

  if (filters?.onlyClosed) params.append('onlyClosed', 'true');
  if (filters?.onlyOpen) params.append('onlyOpen', 'true');
  if (filters?.onlyWon) params.append('onlyWon', 'true');
  if (filters?.onlyDiscussed) params.append('onlyDiscussed', 'true');
  if (filters?.sortBy) params.append('sortBy', filters.sortBy);
  if (filters?.sortOrder) params.append('sortOrder', filters.sortOrder);

  const queryString = params.toString();
  const response = await client.get(`/opportunities/${queryString ? `?${queryString}` : ''}`);
  return response.data
};

export const syncWithSF = async (): Promise<Opportunity[]> => {
  const response = await client.post(`/opportunities/sync`);
  return response.data
}

export const deleteSFConnection = async (): Promise<void> => {
  const response = await client.delete(`/users/disconnect`);
  return response.data;
}
