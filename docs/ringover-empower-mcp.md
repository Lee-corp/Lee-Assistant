# Ringover Empower MCP — Client Onboarding and User Authorization

This guide covers two audiences:

- **Part 1 — Lee admins:** connect a client organization's Ringover Empower MCP
  server to that organization's Lee knowledge base.
- **Part 2 — End users:** authorize their own Ringover account from the Lee
  Chrome extension so the agent can use their Ringover data.

Ringover's Empower MCP server uses **OAuth 2.0 with PKCE and Dynamic Client
Registration (DCR)**. You do not create an OAuth client manually: Lee discovers
the authorization server from the MCP URL and registers itself automatically.

> Ringover's MCP server is read-only. It exposes call, contact, transcript,
> survey, user, group, number and configuration tools. It cannot place calls,
> send SMS, or modify Ringover data.

---

## Before you start

1. Apply the Lee database migration that adds OAuth storage:

   ```bash
   cd lee-backend-v2
   ../.venv/bin/alembic upgrade head
   ```

2. Make sure the customer has **Ringover Empower enabled** for the user and
   team that will be connected. Without Empower, the MCP URL and tools are not
   available.

3. Make sure the Lee backend's public URL is reachable by Ringover's OAuth
   callback:

   ```
   {APP_URL}/knowledge-base/oauth/callback
   ```

   `APP_URL` already includes any path prefix such as `/v2`. For production this
   must be an HTTPS URL.

   Ringover registers this redirect URI automatically during DCR. For local
   development, some providers reject `http://localhost` redirect URIs; use an
   HTTPS tunnel if the connect flow cannot complete locally.

---

# Part 1 — Onboarding a client organization

## 1. Get the client's Ringover MCP URL

The Ringover MCP URL is **unique per Ringover account/team**. It is not a single
public endpoint shared by everyone.

1. Sign in to the client's **Ringover Empower** account.
2. Open the **Empower MCP** page.
3. Copy the **MCP server URL**.

The URL is regional and ends in `/mcp`.

Do **not** paste a Ringover API key or token into Lee. Ringover's MCP uses OAuth,
not API keys.

## 2. Create the knowledge base integration in Lee Admin

In the Lee admin app:

1. Open **Knowledge Base**.
2. Click **New Integration**.
3. Select the **client organization**.
4. Set **Display name**, for example `Ringover`.
5. Set **Provider type** to **MCP server**.
6. Set **Authentication** to **OAuth 2.0 (per user)**.
7. Replace the generated config JSON with the Ringover config below.
8. Leave **Enabled** on.
9. Click **Save**.

## 3. Config JSON

```json
{
  "url": "<paste the client's Ringover Empower MCP URL here>",
  "transport": "streamable_http",
  "auth": {
    "type": "oauth"
  }
}
```

No `client_id` or `client_secret` is needed. Ringover supports Dynamic Client
Registration, so Lee registers itself with Ringover on the first connection.

### Optional: restrict tools

If you want to limit what the agent can call, add a top-level `allowed_tools`
list with the Ringover tool names you want to expose:

```json
{
  "url": "<Ringover Empower MCP URL>",
  "transport": "streamable_http",
  "auth": {
    "type": "oauth"
  },
  "allowed_tools": ["<tool_name_1>", "<tool_name_2>"]
}
```

Leaving `allowed_tools` out exposes all tools the Ringover server advertises.
The Ringover server is read-only, so this is mainly useful for reducing the
number of tools shown to the model.

## 4. Test discovery and registration

Click **Test** on the integration.

For an OAuth MCP server the admin test verifies:

- protected-resource and authorization-server discovery,
- the OAuth client registration (DCR in Ringover's case),
- the authorization server endpoint.

You should see a message like:

> OAuth discovery and client registration succeeded. Authorization server:
> `https://...`

The admin app cannot list Ringover tools at this point because tool listing
requires a signed-in user's token. The user verifies the connection by
authorizing from the extension (Part 2).

## 5. Org entitlement and user availability

Creating an enabled knowledge base integration automatically adds the
`knowledge_base` feature to the organization.

Each user still needs the **Knowledge Base** integration enabled in their own
Lee settings. Users can turn it off without affecting other users.

If a user does not have the **Knowledge Base** toggle, or the integration is not
visible to them, check:

- the integration is **Enabled** in the admin app,
- the user belongs to the correct organization,
- the user has not disabled **Knowledge Base** in Lee settings,
- the global **Knowledge Base** integration kill switch is not off.

## Notes and limitations

- One Ringover MCP URL is tied to one Ringover account/team. If the client has
  multiple Ringover teams, confirm which team URL should be used, or create one
  Lee knowledge base integration per team.
- Tokens are stored encrypted per `(integration, user)`.
- Lee refreshes access tokens automatically and marks the connection as
  `needs_reconnect` if Ringover rejects the refresh token.
- Disabling the Lee integration or the user's Knowledge Base toggle stops the
  agent from using Ringover; it does not delete Ringover data.

---

# Part 2 — Authorizing Ringover from the extension

Each user authorizes their own Ringover account. The admin cannot authorize on
their behalf.

## Prerequisites

The user needs:

- a Lee account in the organization that has the Ringover integration,
- **Knowledge Base** enabled in Lee,
- a Ringover account with **Empower** enabled,
- access to the same Ringover team whose MCP URL the admin configured.

## Steps

1. Open the Lee Chrome extension.
2. Go to **Settings** and confirm **Knowledge Base** is enabled.
3. Open an opportunity.
4. In the opportunity's **Knowledge Base** section, Lee shows:
   **Connect Ringover** (or the display name chosen by the admin).
5. Click **Connect**.
6. A browser window opens to the Ringover sign-in / consent page.
7. Sign in to Ringover and approve access.
8. Ringover redirects back to Lee, and the browser window closes.
9. The opportunity's knowledge base section refreshes. The connection is now
   active for that user.

No client ID or secret is entered by the user. Ringover's consent screen and
Lee's DCR handle the OAuth registration.

## What the user sees

- **Connect `<name>`** — the integration exists but this user has not authorized
  it yet.
- **No connect prompt** — the user's token is available and the agent can use
  the Ringover tools.
- **Connect prompt reappears / needs reconnect** — the refresh token was
  rejected or revoked. The user repeats the connect flow.

## Reconnect and revoke

- To reconnect, repeat the steps above.
- To revoke access, the user can revoke the Empower MCP connection from their
  Ringover account, or an admin can disconnect the integration through Lee's
  OAuth disconnect endpoint.
- Revoking Ringover access does not remove the Lee integration; it only means
  the user must authorize again before the tools work.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| No **Connect** button | Integration is disabled, user is in another org, Knowledge Base is disabled for the user, or the global Knowledge Base kill switch is off. |
| Connect window closes with an error | The Ringover MCP URL is wrong, the URL does not end in `/mcp`, or the user's Ringover account does not have Empower. |
| `redirect_uri` error | The Lee public URL changed. Confirm `APP_URL` and the resulting `/knowledge-base/oauth/callback` URL are stable and reachable. |
| Connection says **needs reconnect** | Ringover revoked or expired the refresh token. Run the connect flow again. |
| The agent has no Ringover tools | The user is not connected, the integration is disabled, or an `allowed_tools` filter removed the tools. |
| Admin **Test** succeeds but users still cannot connect | Admin test only covers discovery/DCR. Each user must complete their own Ringover consent. |
| Local development fails | Ringover may reject non-HTTPS redirect URIs. Use an HTTPS tunnel and set `APP_URL` to that public URL. |

---

## References

- [Ringover Help Center — How to configure Empower MCP](https://support.ringover.com/hc/en-us/articles/51424036693137-How-to-configure-Empower-MCP)
- [Ringover — MCP server overview](https://www.ringover.com/blog/mcp-sales)
