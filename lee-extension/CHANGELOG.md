# lee-extension

## 2.5.0

### Minor Changes

- e00b67d: Add a generic, per-organization Internal Knowledge Base integration. Organizations can configure one or more knowledge base providers from the admin app (`mcp` servers, whose tools are exposed directly to the agent, or an `http_prompt` endpoint). The agent retrieves context on the fly during the conversation, retrieved snippets are recorded, and they are shown in a Knowledge Base section on the opportunity details page. The provider is configured per organization and is not tied to any specific vendor.
- 24d731f: Add an "External AI Tools (MCP)" integration: connect Claude, ChatGPT, Cursor
  and other MCP clients to your Lee opportunity context (metadata, chat
  transcript, documents) through a secure remote MCP server, with a Settings card
  to view the connection URL and available tools.
- 63a1ebe: Add per-user integration toggles (Settings page + onboarding step) for Modjo, chat file attachments, Ringover and email, plus admin runtime feature management to enable/disable and hide an integration for all users.
- 67c416d: Add file attachments in chat — attach files to messages in the opportunity chat (text-extractable files + PDF). Availability is governed by the `attachments` integration: the global switch in the admin app (or the user's own setting) enables/disables it, with no separate deploy flag.

## 2.4.0

### Patch Changes

- 2588393: fix: UI fixes and bug fixes for release

## 2.3.2

## 2.3.1

## 2.3.0

### Minor Changes

- 8285f1b: modjo integration
- 0cc50e0: Added two different modes: discuss and todo. users of old extensions will not be able to create todos anymore
- 4802b0f: Added google oauth, email verification and pass reset

### Patch Changes

- 0cc50e0: Fixed todo button and filters and some flows that were not working before
- 4c53916: fxies of modjo and auth google

## 2.2.0

### Minor Changes

- f39bb83: todos filters and restructuring of page ordering

### Patch Changes

- fccecc4: Updated the ui for the todos list and header

## 2.1.5

### Patch Changes

- 3a83be2: Downgraded pnpm version

## 0.1.0

### Minor Changes

- first MVP release
  - Added working opportunities list with filters and sort and searching.
  - Login/Register with website info preparing to add more context.
  - Opportunity-aware chat agent.
  - Salesforce imports and syncs.
    and other features...
