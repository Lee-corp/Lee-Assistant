# Lee Assistant Backend V2

This is the Python-based backend (v2) for the Lee Assistant extension.

## Getting Started

### Prerequisites

- [uv](https://github.com/astral-sh/uv) (Modern Python package manager)
- Python 3.14+

### Installation

1. Install dependencies:
   ```bash
   uv sync
   ```

2. Copy the example environment file and fill in the secrets:
   ```bash
   cp example.env .env
   ```

### Running the server

To launch the backend on port 8001 (to avoid conflict with the original backend):

```bash
uv run uvicorn app.main:app --port 8001 --reload
```

## API Endpoints

The API is structured with a `/v2` prefix to align with the extension's requests:

- `GET /v2/health`: Health check
- `POST /v2/chat/messages/{opportunity_id}`: Send a message to the agent
- `GET /v2/chat/messages/{opportunity_id}`: Get message history
- `POST /v2/chat/transcribe`: Transcribe audio
- `POST /v2/chat/messages/create_opp`: Multi-turn opportunity creation agent

## Remote MCP server

The backend can expose a user's opportunity context to external AI tools
(Claude, ChatGPT, Cursor, …) over the Model Context Protocol so those tools can
run their own generation features (slides, documents, summaries) on Lee data.
Access is scoped to the authenticated user: an MCP client can only read
opportunities linked to the user who connected.

There is no deploy-time enable flag: the server is mounted at startup (and
skipped entirely only if its auth provider cannot be configured), and
availability is controlled from the admin app (the global kill switch) and each
user's own preference, exactly like the other integrations. The connection
details are reused from existing settings: the public URL is derived from
`APP_URL` (i.e. `{APP_URL}/mcp`; `APP_URL` already includes the `/v2` proxy
prefix), the upstream login uses the shared Google OAuth credentials
(`GOOGLE_OAUTH_CREDENTIALS_PATH`), OAuth client/token state is stored in the
`mcp_oauth_storage` table (created by an Alembic migration, encrypted at rest)
so it survives restarts and is shared across replicas, and the JWTs issued to
MCP clients are signed with `SESSION_SECRET`.

Deployment notes:

- Run the migrations so `mcp_oauth_storage` exists (`alembic upgrade head`).
  Startup logs an error if the table is missing (the OAuth store is created by
  migration, not at runtime).
- The Fernet key for the encrypted OAuth store is derived from `SESSION_SECRET`;
  rotating that secret invalidates stored client registrations/upstream tokens,
  so connected users must re-connect. Rotate deliberately.
- The shared Google OAuth client must have the MCP callback registered:
  `{APP_URL}/mcp/auth/callback`.
- The MCP app is mounted at `/mcp` and its OAuth discovery routes are exposed at
  the origin root (`/.well-known/...`), so the reverse proxy must forward
  root-level `/.well-known/*` to this service for Claude/ChatGPT connectors to
  complete discovery.
- Requests to the MCP endpoint are rate-limited per client (bearer token, else
  IP) in-process; behind multiple replicas add an edge/gateway limit as well.

For local development without a Google app, static bearer tokens can be used
instead. `MCP_DEV_TOKENS` is ignored when `APP_ENV=prod`; set `email_verified` to
allow matching a token to a Lee account by email:

```env
MCP_DEV_TOKENS={"dev-token": {"client_id": "dev", "scopes": ["openid", "email"], "email": "you@example.com", "email_verified": true}}
```

Once connected, an MCP client can call `list_opportunities`,
`get_opportunity`, `get_opportunity_chat`, `list_opportunity_documents`,
`get_opportunity_context`, and `save_document`. `GET /v2/mcp/connection-info`
returns whether the server is available, the public URL, and the tool list for
the client UI.

