import { useCallback, useState } from "react"

import {
  ATTACHMENT_ALLOWED_EXTENSIONS,
  ATTACHMENT_MAX_FILES,
  ATTACHMENT_MAX_FILE_SIZE_MB,
} from "./config"
import type { PendingAttachment, RejectedFile } from "./types"

let attachmentIdCounter = 0

const getFileExtension = (filename: string): string => {
  const lastDot = filename.lastIndexOf(".")
  if (lastDot <= 0 || lastDot === filename.length - 1) return ""
  return filename.slice(lastDot + 1).toLowerCase()
}

/**
 * State management for files pending attachment to the next chat message.
 *
 * Client-side validation mirrors the backend limits (extension/count/size) so users
 * get immediate feedback (including on drag-and-drop); the backend still re-validates everything.
 */
export const useChatAttachments = () => {
  const [attachments, setAttachments] = useState<PendingAttachment[]>([])

  const addFiles = useCallback(
    (files: FileList | File[]): { accepted: PendingAttachment[]; rejected: RejectedFile[] } => {
      const accepted: PendingAttachment[] = []
      const rejected: RejectedFile[] = []

      Array.from(files).forEach((file) => {
        if (attachments.length + accepted.length >= ATTACHMENT_MAX_FILES) {
          rejected.push({
            name: file.name,
            reason: `only ${ATTACHMENT_MAX_FILES} files can be attached per message`,
          })
          return
        }
        const ext = getFileExtension(file.name)
        if (!ext || !ATTACHMENT_ALLOWED_EXTENSIONS.has(ext)) {
          rejected.push({
            name: file.name,
            reason: "file type not supported",
          })
          return
        }
        if (file.size === 0) {
          rejected.push({ name: file.name, reason: "file is empty" })
          return
        }
        if (file.size > ATTACHMENT_MAX_FILE_SIZE_MB * 1024 * 1024) {
          rejected.push({
            name: file.name,
            reason: `file is larger than ${ATTACHMENT_MAX_FILE_SIZE_MB}MB`,
          })
          return
        }

        accepted.push({
          id: `pending-attachment-${Date.now()}-${attachmentIdCounter++}`,
          file,
          name: file.name,
          size: file.size,
          type: file.type,
        })
      })

      if (accepted.length > 0) {
        setAttachments((prev) => [...prev, ...accepted])
      }

      return { accepted, rejected }
    },
    [attachments.length]
  )

  const removeAttachment = useCallback((id: string) => {
    setAttachments((prev) => prev.filter((att) => att.id !== id))
  }, [])

  const clearAttachments = useCallback(() => {
    setAttachments([])
  }, [])

  return {
    attachments,
    addFiles,
    removeAttachment,
    clearAttachments,
    hasAttachments: attachments.length > 0,
  }
}
