# Missing Endpoints in lee-backend-v2

Endpoints present in lee-backend (NestJS) but not in lee-backend-v2 (FastAPI).

## Auth

| Method | Route | Function | Description |
|--------|-------|----------|-------------|
| GET | `/auth/all` | getAll | Get all accounts |
| GET | `/auth/salesforce` | redirectToSalesforce | Redirect to Salesforce OAuth |
| GET | `/auth/salesforce/callback` | handleCallback | Handle Salesforce OAuth callback |

## Users

| Method | Route | Function | Description |
|--------|-------|----------|-------------|
| POST | `/users/disconnect` | disconnect | Disconnect user |
| POST | `/users/test_sf_connection` | testSFConnection | Test Salesforce connection |
| SSE | `/users/check-sf-connection` | getSfConnectionState | Check SF connection state (SSE) |

## Chat

| Method | Route | Function | Description |
|--------|-------|----------|-------------|
| SSE | `/chat/:opportunityId/message/stream` | sendMessageStream | Send message and stream response (SSE) |

## Opportunities

| Method | Route | Function | Description |
|--------|-------|----------|-------------|
| POST | `/opportunities/sync/start` | startSync | Start a sync |
| GET | `/opportunities/sync/last` | getLastSync | Get last sync info |
| SSE | `/opportunities/sync/:syncId/progress` | syncProgress | Stream sync progress (SSE) |
| GET | `/opportunities/sync/:syncId/status` | getSyncStatus | Get sync status |
| POST | `/opportunities/sync` | sync | Trigger sync |

## App

| Method | Route | Function | Description |
|--------|-------|----------|-------------|
| GET | `/` | getServerStatus | Server status |
| GET | `/oauth/callback` | getHome | OAuth callback |

## Summary

- **Total missing:** 13 endpoints
- **SSE endpoints:** 3 (will need FastAPI `StreamingResponse` or `EventSourceResponse`)
- **Sync-related:** 5 endpoints (largest missing group)
