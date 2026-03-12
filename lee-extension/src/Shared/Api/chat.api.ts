import type { ChatMessage } from "~Shared/Types";
import { client } from "./client.api";

export const createConversation = async (opportunityId: string, threadId?: string | null) => {
  const response = await client.post(`/chat/init`, {
    opportunityId,
    threadId
  });
  return response.data
}

export const getMessages = async (opportunityId: string) => {
  const response = await client.get(`/chat/messages/${opportunityId}`)

  return response.data as ChatMessage[]
}

export const transcribeAudio = async (audioBlob: Blob) => {
  const formData = new FormData()
  formData.append('audio', audioBlob, 'recording.webm')
  const response = await client.post('/chat/transcribe', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })
  return response.data as { transcript: string, audioBase64: string, audioMimeType: string }
}
