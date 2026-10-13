/**
 * Config for chat file attachments.
 *
 * Availability is the `attachments` integration (global admin flag + the
 * user's own preference) — there is no separate build-time kill switch.
 */
export const ATTACHMENT_MAX_FILES = 5
export const ATTACHMENT_MAX_FILE_SIZE_MB = 10

/** Mirror of the backend allowlist (settings.chat_attachments.allowed_extensions). */
export const ATTACHMENT_ACCEPT =
  ".txt,.md,.csv,.json,.log,.xml,.html,.htm,.py,.js,.ts,.tsx,.jsx,.yaml,.yml,.sql,.pdf"
