import type { ChatMessage } from "~Shared/Types"

import { clientV2 } from "./client.api"

export const createConversation = async (
  opportunityId: string,
  threadId?: string | null
) => {
  const response = await clientV2.post(`/v2/chat/init`, {
    opportunityId,
    threadId
  })
  return response.data
}

export const getMessages = async (
  opportunityId: string,
  skip: number = 0,
  limit: number = 20
) => {
  const response = await clientV2.get(`/v2/chat/messages/${opportunityId}`, {
    params: { skip, limit }
  })

  return response.data as ChatMessage[]
}

export const sendMessage = async (
  opportunityId: string,
  query: string,
  mode?: string
): Promise<CreateOppResponse> => {
  const response = await clientV2.post(`/v2/chat/messages/${opportunityId}`, {
    query,
    mode: mode || "discuss"
  })
  return response.data as CreateOppResponse
}

// --- Create Opportunity via Agent chat ---

export interface ConfirmationOption {
  tool_call_id: string
  title: string
  description: string
  choices: string[]
}

export interface ConfirmationRequest {
  options: ConfirmationOption[]
}

export interface CreateOppTextResponse {
  type: "text"
  content: string
  conversation_id: string
}

export interface CreateOppConfirmationResponse {
  type: "confirmation"
  confirmation: ConfirmationRequest
  conversation_id: string
}

export type CreateOppResponse =
  | CreateOppTextResponse
  | CreateOppConfirmationResponse

export interface ModjoSummaryDocument {
  id: number
  title: string
  content: string
  created_at: string | null
  updated_at: string | null
}

export const sendCreateOppMessage = async (
  type: "request" | "resolution" | "finish",
  message?: string,
  decisions?: Record<string, boolean>
): Promise<CreateOppResponse> => {
  const response = await clientV2.post("/v2/chat/messages/create_opp", {
    type,
    message: message ?? null,
    decisions: decisions ?? null
  })
  return response.data as CreateOppResponse
}

export const resolveConfirmation = async (
  opportunityId: string,
  decisions: Record<string, boolean>,
  mode?: string
): Promise<CreateOppResponse> => {
  const response = await clientV2.post(
    `/v2/chat/messages/${opportunityId}/resolve`,
    {
      decisions,
      mode: mode || "discuss"
    }
  )
  return response.data as CreateOppResponse
}

export const transcribeAudio = async (audioBlob: Blob) => {
  const formData = new FormData()
  formData.append("audio", audioBlob, "recording.webm")
  const response = await clientV2.post("/v2/chat/transcribe", formData, {
    headers: { "Content-Type": "multipart/form-data" }
  })
  return response.data as { transcript: string }
}

export const syncModjoContext = async (
  opportunityId: string
): Promise<{ status: string; detail: string }> => {
  const response = await clientV2.post(`/v2/modjo/sync/${opportunityId}`)
  return response.data
}

export const getModjoSummary = async (
  opportunityId: string
): Promise<ModjoSummaryDocument[]> => {
  const response = await clientV2.get(`/v2/modjo/summary/${opportunityId}`)
  return response.data
}
