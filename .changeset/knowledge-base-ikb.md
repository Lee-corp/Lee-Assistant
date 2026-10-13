---
"lee-extension": minor
---

Add a generic, per-organization Internal Knowledge Base integration. Organizations can configure one or more knowledge base providers from the admin app (`mcp` servers, whose tools are exposed directly to the agent, or an `http_prompt` endpoint). The agent retrieves context on the fly during the conversation, retrieved snippets are recorded, and they are shown in a Knowledge Base section on the opportunity details page. The provider is configured per organization and is not tied to any specific vendor.
