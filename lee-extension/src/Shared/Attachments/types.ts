/** A file picked by the user, waiting to be sent with the next message. */
export interface PendingAttachment {
  id: string
  file: File
  name: string
  size: number
  type: string
}

/** A file rejected by client-side validation, with a user-facing reason. */
export interface RejectedFile {
  name: string
  reason: string
}

/** Read model of the backend ChatAttachmentRead schema. */
export interface ChatAttachmentRead {
  id: string
  message_id: string
  conversation_id: string | null
  filename: string
  mime_type: string | null
  size_bytes: number
  created_at?: string | null
}
