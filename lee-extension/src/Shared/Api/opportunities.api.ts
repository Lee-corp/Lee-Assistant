import type {
  AiExtractResult,
  ConversationalExtractResult,
  CreateOpportunityDto,
  Opportunity,
  OpportunityFields,
  UpdateOpportunityDto
} from "~Shared/Types"

import { client, clientV2 } from "./client.api"

export const filterLabels = {
  all: "All",
  mine: "Mine",
  open: "Open",
  closed: "Closed",
  won: "Won",
  discussed: "Discussed"
  // modjoSynced: "Modjo Synced",
  // modjoCallsAvailable: "Modjo Calls Available"
} as const

export const sourceLabels: Record<OpportunitySource, string> = {
  all: "All Sources",
  salesforce: "Salesforce",
  standalone: "Manual"
}

export type AllFilters = keyof typeof filterLabels
export type ValidFilters = Exclude<AllFilters, "all">

export type AppliedFilters = Record<ValidFilters, boolean>

export type OpportunitySource = "salesforce" | "standalone" | "all"

export interface Sort {
  sortBy:
    | "closeDate"
    | "creationDate"
    | "amount"
    | "probability"
    | "name"
    | "stage"
  sortOrder: "ASC" | "DESC"
}

export interface OpportunityQuery {
  filters: AppliedFilters
  sort: Sort
  cursor?: string
  limit?: number
  search?: string
  source?: OpportunitySource
}

export interface PaginatedOpportunitiesResponse {
  data: Opportunity[]
  nextCursor: string | null
  hasMore: boolean
  total: number
}

export const getOpportunities = async ({
  filters,
  sort,
  cursor,
  limit,
  search,
  source
}: OpportunityQuery): Promise<PaginatedOpportunitiesResponse> => {
  const params = new URLSearchParams()

  Object.entries(filters).forEach(([key, value]) => {
    if (value) {
      const filter = `only${key.charAt(0).toUpperCase() + key.slice(1)}`
      params.append(filter, "true")
    }
  })
  if (sort.sortBy) params.append("sortBy", sort.sortBy)
  if (sort.sortOrder) params.append("sortOrder", sort.sortOrder)
  if (cursor) params.append("cursor", cursor)
  if (limit) params.append("limit", limit.toString())
  if (search && search.trim()) params.append("search", search.trim())
  if (source && source !== "all") params.append("source", source)

  const queryString = params.toString()
  const response = await client.get(
    `/opportunities/${queryString ? `?${queryString}` : ""}`
  )
  return response.data
}

export const getOpportunityBySalesforceId = async (
  salesforceId: string
): Promise<Opportunity | null> => {
  try {
    const response = await client.get(`/opportunities/sf/${salesforceId}`)
    return response.data
  } catch {
    return null
  }
}

export const getOpportunityById = async (id: string): Promise<Opportunity> => {
  const response = await clientV2.get(`/v2/opportunities/${id}`)
  return response.data
}

export const createOpportunity = async (
  data: CreateOpportunityDto
): Promise<Opportunity> => {
  const response = await client.post(`/opportunities`, data)
  return response.data
}

export const updateOpportunity = async (
  id: string,
  data: UpdateOpportunityDto
): Promise<Opportunity> => {
  const response = await client.put(`/opportunities/${id}`, data)
  return response.data
}

export const deleteOpportunity = async (id: string): Promise<void> => {
  await client.delete(`/opportunities/${id}`)
}

export const syncWithSF = async (): Promise<Opportunity[]> => {
  const response = await client.post(`/opportunities/sync`)
  return response.data
}

export const generateMeddicAnalysis = async (
  id: string
): Promise<{ meddic_analysis: string }> => {
  const response = await clientV2.post(`/v2/opportunities/${id}/meddic`)
  return response.data
}

export const deleteSFConnection = async (): Promise<void> => {
  const response = await client.delete(`/users/disconnect`)
  return response.data
}

export interface SyncProgressEvent {
  phase: "fetching_ids" | "fetching_records" | "saving" | "completed" | "error"
  progress: number
  totalRecords: number
  savedRecords: number
  currentBatch: number
  totalBatches: number
  message?: string
}

export interface SyncStatus {
  id: string
  userId: string
  status:
    | "pending"
    | "fetching_ids"
    | "fetching_records"
    | "saving"
    | "completed"
    | "failed"
  totalRecords: number
  savedRecords: number
  currentBatch: number
  totalBatches: number
  error: string | null
  startedAt: string
  completedAt: string | null
}

/**
 * Start an async sync. Returns immediately with syncId.
 * Use EventSource to subscribe to progress at /opportunities/sync/{syncId}/progress
 */
export const startAsyncSync = async (): Promise<{ syncId: string }> => {
  const response = await client.post("/opportunities/sync/start")
  return response.data
}

/**
 * Get current sync status by syncId.
 */
export const getSyncStatus = async (syncId: string): Promise<SyncStatus> => {
  const response = await client.get(`/opportunities/sync/${syncId}/status`)
  return response.data
}

/**
 * Get the latest sync status for the current user.
 */
export const getLastSyncStatus = async (): Promise<SyncStatus | null> => {
  const response = await client.get(`/opportunities/sync/last`)
  return response.data
}

export const aiConversationalExtract = async (
  messages: Array<{ role: string; content: string }>
): Promise<ConversationalExtractResult> => {
  const response = await clientV2.post(
    `/v2/opportunities/ai/conversational-extract`,
    { messages }
  )
  return response.data
}

export const aiExtractFields = async (
  description: string
): Promise<AiExtractResult> => {
  const response = await clientV2.post(`/v2/opportunities/ai/extract`, {
    description
  })
  return response.data
}

export const aiCompileConfirmation = async (
  fields: OpportunityFields
): Promise<string> => {
  const response = await clientV2.post(`/v2/opportunities/ai/compile`, {
    fields
  })
  return response.data
}

export const aiProcessChanges = async (
  currentFields: OpportunityFields,
  changeDescription: string
): Promise<OpportunityFields> => {
  const response = await clientV2.post(`/v2/opportunities/ai/changes`, {
    currentFields,
    changeDescription
  })
  return response.data
}
