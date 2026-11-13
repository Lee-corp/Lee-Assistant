# Gmail MCP — Google Cloud and Lee Admin Configuration

This guide configures Google's official **Gmail MCP server** as an OAuth-backed
knowledge base in Lee.

It covers:

1. Google Cloud / Google Auth Platform setup.
2. Lee backend environment configuration.
3. Creating the knowledge base integration in the Lee admin app.
4. Authorizing from the extension.
5. External-app requirements and troubleshooting.

---

## Important: availability and external apps

The Gmail MCP server is a **Google Workspace Developer Preview** feature as of
November 2026.

Before planning an external customer rollout, review Google's Developer Preview
Program terms:

- Pre-GA APIs may not be included in public applications before General
  Availability.
- You may not grant end users outside your domain/company access to developer
  apps built on Pre-GA APIs unless Google has granted permission for that
  feature.

The Gmail API scopes used here (`gmail.readonly`, `gmail.compose`) are
**restricted scopes**. An External OAuth app normally requires Google OAuth
verification and may require a restricted-scope security assessment (CASA). Use
**Internal** user type while testing with a single Workspace domain. For external
customers, confirm Google's current verification and Developer Preview
requirements before launch.

The Gmail MCP server:

- endpoint: `https://gmailmcp.googleapis.com/mcp/v1`
- transport: Streamable HTTP
- auth: OAuth 2.0 with a **pre-registered OAuth client** (no DCR documented)
- scopes documented by Google: `gmail.readonly`, `gmail.compose`
- tools include search/read, labels and drafts; there is **no send tool**

---

## Before you start

1. Apply the Lee database migration:

   ```bash
   cd lee-backend-v2
   ../.venv/bin/alembic upgrade head
   ```

2. Confirm the Lee backend public URL. The OAuth redirect URI is:

   ```
   {APP_URL}/knowledge-base/oauth/callback
   ```

   `APP_URL` includes any path prefix such as `/v2`. In production it must be
   HTTPS and must exactly match the URI registered in Google Cloud.

3. Have access to:

   - the Google Cloud project that owns the OAuth client,
   - the Google Auth Platform / OAuth consent screen,
   - the Lee admin app,
   - a Google Workspace account enrolled in the Developer Preview Program (for
     the Gmail MCP API).

---

# Part 1 — Google Cloud console

## 1. Select or create the project

Use a dedicated Google Cloud project for the Lee Gmail integration. Do not reuse
an unrelated project with different OAuth branding or scopes.

Note the **project ID**; you will enable two APIs in it.

## 2. Enable the Gmail API and Gmail MCP API

In **Google Cloud Console → APIs & Services → Library**, enable:

- **Gmail API** — `gmail.googleapis.com`
- **Gmail MCP API** — `gmailmcp.googleapis.com`

CLI:

```bash
gcloud services enable \
  gmail.googleapis.com \
  gmailmcp.googleapis.com \
  --project=YOUR_PROJECT_ID
```

The Gmail MCP API requires the Google Cloud project to be registered in the
Google Workspace Developer Preview Program. If the API cannot be enabled or
requests are rejected, verify the project is registered with the program.

## 3. Configure the OAuth consent screen

Go to **Google Auth Platform** (or **APIs & Services → OAuth consent screen**).

### Branding

- **App name:** e.g. `Lee Assistant`
- **User support email:** a monitored support address
- **Developer contact information:** a monitored engineering/support address
- Add the **authorized domains** used by Lee (for example `lee-agent.com`).
- Add the public **privacy policy** and, if required, **terms of service** and
  **homepage** URLs. External verification requires these.

### Audience

- **Internal** — only users in your own Google Workspace domain. This avoids
  public verification but is not suitable for external customers.
- **External** — required for customers outside your Workspace domain. While the
  app is in testing, add each tester under **Test users**.

### Data Access / Scopes

Add these scopes:

```
openid
https://www.googleapis.com/auth/userinfo.email
https://www.googleapis.com/auth/userinfo.profile
https://www.googleapis.com/auth/gmail.readonly
https://www.googleapis.com/auth/gmail.compose
```

`gmail.readonly` is used to search and read messages/threads.
`gmail.compose` is required by Google's Gmail MCP server for draft/label tools,
even if you only expose read tools in Lee.

Save the consent screen configuration.

## 4. Create the OAuth client

Go to **Google Auth Platform → Clients → Create Client**.

1. Application type: **Web application**.
2. Name: e.g. `Lee Gmail MCP`.
3. **Authorized redirect URIs** — add every environment that will connect:
   - Production: `https://<your-api-host>/<prefix>/knowledge-base/oauth/callback`
   - Local/testing: the exact local equivalent, if Google accepts it.
4. Select **Use this client for an AI-powered agent**.
5. Click **Create**.
6. Copy the **Client ID** and **Client Secret**.

The “AI-powered agent” setting is mandatory for the Gmail MCP server. Requests
from a client without it are rejected. If an existing client cannot be updated
with that setting, create a new OAuth client dedicated to Lee.

Do not put the client secret in source control. In Lee it is referenced through
an environment variable.

---

# Part 2 — Lee backend configuration

Set the Gmail OAuth client secret in the Lee backend environment:

```bash
GMAIL_MCP_CLIENT_SECRET=<the OAuth client secret from Google>
```

Optional OAuth settings:

```bash
# Optional Fernet key. If omitted, Lee derives a key from SESSION_SECRET.
KNOWLEDGE_BASE_OAUTH_ENCRYPTION_KEY=

# Optional override. Defaults to {APP_URL}/knowledge-base/oauth/callback.
KNOWLEDGE_BASE_OAUTH_REDIRECT_URI=
```

Restart the Lee backend after changing environment variables.

The client secret is read at connect time through `client_secret_ref` in the
integration config and stored encrypted per integration in
`knowledge_base_oauth_clients`. It is never returned by the admin API.

---

# Part 3 — Create the integration in the Lee admin app

1. Open **Knowledge Base**.
2. Click **New Integration**.
3. Select the client **organization**.
4. Set **Display name**, e.g. `Gmail`.
5. Set **Provider type** to **MCP server**.
6. Set **Authentication** to **OAuth 2.0 (per user)**.
7. Replace the config JSON with the Gmail config below.
8. Leave **Enabled** on.
9. Click **Save**.

## Gmail config JSON

```json
{
  "url": "https://gmailmcp.googleapis.com/mcp/v1",
  "transport": "streamable_http",
  "auth": {
    "type": "oauth",
    "scopes": [
      "https://www.googleapis.com/auth/gmail.readonly",
      "https://www.googleapis.com/auth/gmail.compose"
    ],
    "client_id": "<your Google OAuth client ID>",
    "client_secret_ref": "GMAIL_MCP_CLIENT_SECRET",
    "authorization_server": "https://accounts.google.com",
    "token_endpoint_auth_method": "client_secret_post",
    "extra_authorization_params": {
      "access_type": "offline",
      "prompt": "consent"
    }
  },
  "allowed_tools": [
    "search_threads",
    "get_thread",
    "get_message",
    "list_labels"
  ]
}
```

### Field notes

- `client_id` — the Google OAuth Client ID.
- `client_secret_ref` — name of the backend environment variable holding the
  secret. This is preferred over putting `client_secret` in the config.
- `authorization_server` — `https://accounts.google.com`. Lee still discovers
  the exact authorization and token endpoints.
- `token_endpoint_auth_method` — Google accepts `client_secret_post` for a Web
  application client with a secret.
- `extra_authorization_params` — `access_type=offline` is required to receive a
  refresh token; `prompt=consent` forces a fresh refresh token when reconnecting.
- `allowed_tools` — optional. The example exposes only read tools. Remove it to
  expose every Gmail MCP tool, including `create_draft`, `label_message`,
  `label_thread`, `unlabel_message`, `unlabel_thread`, and `list_drafts`.

You may enter `client_secret` directly instead of `client_secret_ref`. Lee
encrypts it and strips it from the config returned by the admin API, but the
environment-variable approach avoids entering the secret in the UI at all.

## Test the integration

Click **Test**.

For OAuth MCP servers the admin test verifies:

- protected-resource and authorization-server discovery,
- that the OAuth client configuration is usable,
- the authorization server endpoint.

A successful result shows:

> OAuth discovery and client registration succeeded. Authorization server:
> `https://accounts.google.com`

Tool listing requires a user access token, so it is verified from the extension
after a user connects.

## Org entitlement and user availability

Saving an enabled integration adds the `knowledge_base` feature to the
organization. Each user still needs the **Knowledge Base** integration enabled
in their own Lee settings.

---

# Part 4 — Authorizing from the extension

Each user authorizes their own Gmail account.

## Prerequisites

- The user belongs to the organization that has the Gmail integration.
- The user has **Knowledge Base** enabled in Lee.
- The user's Google account is allowed by the OAuth consent screen:
  - same Workspace domain for an Internal app, or
  - added as a **Test user** while an External app is in testing, or
  - covered by the app's production verification.

## Steps

1. Open the Lee Chrome extension.
2. Go to **Settings** and confirm **Knowledge Base** is enabled.
3. Open an opportunity.
4. In the **Knowledge Base** section, click **Connect Gmail**.
5. A browser window opens to Google's sign-in and consent screen.
6. Choose the Google account whose Gmail Lee should search.
7. Approve the requested Gmail scopes.
8. Google redirects back to Lee, and the browser window closes.
9. The knowledge base section refreshes and Gmail is connected for that user.

## Reconnect

If Google revokes the refresh token or the connection is marked
`needs_reconnect`:

1. Click **Connect Gmail** again.
2. Complete Google consent again.
3. Confirm the connection refreshes.

Tokens are stored encrypted per `(integration, user)`. Lee refreshes access
tokens automatically.

---

# Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| `invalid_client` or requests rejected by Gmail MCP | The OAuth client does not have **Use this client for an AI-powered agent** selected. Create/update the client and reconnect. |
| `redirect_uri_mismatch` | The URI registered in Google Cloud does not exactly match `{APP_URL}/knowledge-base/oauth/callback`, including scheme, host, port and path prefix. |
| `access_denied` / “app not verified” | Add the user as a Test user while the External app is in testing, or complete Google verification for production. |
| Gmail MCP API not enabled | Enable `gmailmcp.googleapis.com` in the same project as the OAuth client. |
| Project not recognized by Gmail MCP | Confirm the Google Cloud project is registered in the Google Workspace Developer Preview Program. |
| `insufficient_scope` | Add `gmail.readonly` and `gmail.compose` to the OAuth consent screen scopes, and keep them in the Lee config `scopes` list. |
| Token exchange fails with 400 | Check the client secret, redirect URI, scope, and that the authorization code was not reused or expired. |
| `invalid_grant` on refresh | The user revoked access or Google expired the refresh token. Click **Connect Gmail** again. |
| Admin test succeeds but users cannot connect | Admin test covers discovery/client setup only. Each user must complete Google consent. |
| Gmail connection works but the agent has no tools | Check `allowed_tools`; make sure the names match Gmail MCP tool names. |
| Draft/label actions are unavailable | `allowed_tools` is read-only, or the `gmail.compose` scope was not granted. |
| Local development redirect fails | Google does not accept every localhost redirect. Use an HTTPS tunnel and set `APP_URL` to the public URL. |

---

# External app checklist

Before giving this integration to customers outside your Google Workspace
domain:

- [ ] Confirm Google permits external use of the Gmail MCP server under the
      Developer Preview Program terms.
- [ ] Complete OAuth verification for the restricted Gmail scopes.
- [ ] Complete any required restricted-scope security assessment (CASA).
- [ ] Publish a privacy policy that covers Gmail data access, storage and
      retention.
- [ ] Verify the authorized domains used by the OAuth branding.
- [ ] Provide the verification demo/video and homepage if Google requests them.
- [ ] Confirm the customer's Google Workspace admin allows the app/scopes if
      API access control is enforced.
- [ ] Decide retention for retrieved email content. Lee records knowledge base
      tool results against opportunities; Gmail snippets may contain sensitive
      customer data.
- [ ] Keep `allowed_tools` read-only unless draft/label writes are explicitly
      required.

---

# Gmail MCP tool reference

Google's current Gmail MCP toolset:

- `search_threads`
- `get_thread`
- `get_message`
- `list_labels`
- `label_message`
- `label_thread`
- `unlabel_message`
- `unlabel_thread`
- `list_drafts`
- `create_draft`

There is no send tool. Sending is not available through this MCP server.

---

## References

- [Gmail MCP reference](https://developers.google.com/workspace/gmail/api/reference/mcp)
- [Configure the Gmail MCP server](https://developers.google.com/workspace/gmail/api/guides/configure-mcp-server)
- [Google Workspace MCP servers](https://developers.google.com/workspace/guides/configure-mcp-servers)
- [Google Workspace Developer Preview Program](https://developers.google.com/workspace/preview)
