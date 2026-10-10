import type { CreateOppResponse } from "./chat.api"
import { clientV2 } from "./client.api"

import type { ChatAttachmentRead } from "~Shared/Attachments/types"

/**
 * Chat attachments API (feature-flagged, default off — see
 * ~Shared/Attachments/config.ts).
 *
 * Duplicated from chat.api.ts sendMessage instead of modifying it, so the
 * existing JSON send path stays untouched. The backend re-validates all
 * limits (count/size/extensions) server-side.
 */
export const sendMessageWithAttachments = async (
  opportunityId: string,
  query: string,
  mode: string,
  files: File[]
): Promise<CreateOppResponse> => {
  const formData = new FormData()
  formData.append("query", query)
  formData.append("mode", mode)
  files.forEach((file) => formData.append("files", file, file.name))

  const response = await clientV2.post(
    `/v2/chat/messages/${opportunityId}/attachments`,
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
    }
  )
  return response.data as CreateOppResponse
}

export const getConversationAttachments = async (
  opportunityId: string
): Promise<ChatAttachmentRead[]> => {
  const response = await clientV2.get(`/v2/chat/attachments/${opportunityId}`)
  return response.data as ChatAttachmentRead[]
}
