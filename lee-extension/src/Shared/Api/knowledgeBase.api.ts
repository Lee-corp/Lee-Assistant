import { clientV2 } from "./client.api"

export interface KnowledgeBaseDocument {
  id: number
  title: string
  content: string
  created_at: string | null
  updated_at: string | null
}

export interface KnowledgeBaseIntegration {
  id: string
  name: string
  provider_type: string
  enabled: boolean
}

export interface KnowledgeBaseRetrieveResponse {
  status: string
  documents: { title: string; content: string }[]
}

export const getKnowledgeBaseContext = async (
  opportunityId: string
): Promise<KnowledgeBaseDocument[]> => {
  const response = await clientV2.get(
    `/v2/knowledge-base/context/${opportunityId}`
  )
  return response.data
}

export const getKnowledgeBaseIntegrations = async (
  opportunityId: string
): Promise<KnowledgeBaseIntegration[]> => {
  const response = await clientV2.get(
    `/v2/knowledge-base/integrations/${opportunityId}`
  )
  return response.data
}

export const retrieveKnowledgeBaseContext = async (
  opportunityId: string,
  query: string
): Promise<KnowledgeBaseRetrieveResponse> => {
  const response = await clientV2.post(
    `/v2/knowledge-base/retrieve/${opportunityId}`,
    { query }
  )
  return response.data
}
