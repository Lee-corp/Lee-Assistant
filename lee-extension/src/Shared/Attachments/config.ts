/**
 * Feature flag + limits for chat file attachments.
 *
 * Self-contained config for the attachments module. Everything attachment-
 * related is gated on CHAT_ATTACHMENTS_ENABLED, so the feature can be
 * disabled (or removed) independently of the rest of the chat code.
 *
 * Kill switch: set PLASMO_PUBLIC_CHAT_ATTACHMENTS_ENABLED to "false" (or
 * leave it unset) and the attachment UI disappears entirely. The backend
 * has a matching CHAT_ATTACHMENTS_ENABLED flag (default off as well).
 */
export const CHAT_ATTACHMENTS_ENABLED =
  process.env.PLASMO_PUBLIC_CHAT_ATTACHMENTS_ENABLED === "true"

export const ATTACHMENT_MAX_FILES = 5
export const ATTACHMENT_MAX_FILE_SIZE_MB = 10

/** Mirror of the backend allowlist (settings.chat_attachments.allowed_extensions). */
export const ATTACHMENT_ACCEPT =
  ".txt,.md,.csv,.json,.log,.xml,.html,.htm,.py,.js,.ts,.tsx,.jsx,.yaml,.yml,.sql,.pdf"
