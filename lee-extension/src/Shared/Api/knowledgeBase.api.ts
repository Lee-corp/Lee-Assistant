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
  auth_type?: "oauth" | "none" | null
  connected?: boolean
  needs_reconnect?: boolean
  expires_at?: string | null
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

export const connectKnowledgeBaseOAuth = async (
  configId: string
): Promise<string> => {
  const response = await clientV2.post(
    `/v2/knowledge-base/oauth/${configId}/connect`,
    { ext_id: chrome.runtime.id }
  )
  return response.data.authorization_url
}

export const disconnectKnowledgeBaseOAuth = async (
  configId: string
): Promise<void> => {
  await clientV2.delete(`/v2/knowledge-base/oauth/${configId}`)
}
