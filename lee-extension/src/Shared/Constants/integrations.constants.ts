/**
 * Display metadata for integrations managed by the user (Settings + onboarding).
 *
 * The source of truth for which integrations exist and whether they are
 * available is the backend registry; this only provides presentation copy and
 * a fallback for unknown keys.
 */
export interface IntegrationDisplayInfo {
  label: string
  description: string
}

export const INTEGRATION_DISPLAY: Record<string, IntegrationDisplayInfo> = {
  modjo: {
    label: "Modjo",
    description:
      "Enrich Lee with call recordings and AI-generated deal summaries."
  },
  attachments: {
    label: "File Attachments",
    description:
      "Attach files to your messages so Lee can use them as context."
  },
  knowledge_base: {
    label: "Knowledge Base",
    description:
      "Let Lee consult your organization's internal knowledge base during conversations."
  },
  ringover: {
    label: "Ringover",
    description:
      "Add calling context from Ringover to your conversations with Lee."
  },
  email: {
    label: "Email",
    description:
      "Add recent emails with your opportunity contact to your conversations with Lee (from Salesforce, or from Gmail if connected)."
  },
  mcp: {
    label: "External AI Tools (MCP)",
    description:
      "Connect Claude, ChatGPT and other AI tools to your opportunity context through a secure MCP server."
  }
}

export const getIntegrationDisplay = (
  key: string
): IntegrationDisplayInfo =>
  INTEGRATION_DISPLAY[key] ?? { label: key, description: "" }
