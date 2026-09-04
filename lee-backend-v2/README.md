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
uv run uvicorn lee_backend_v2.main:app --port 8001 --reload
```

## API Endpoints

The API is structured with a `/v2` prefix to align with the extension's requests:

- `GET /v2/health`: Health check
- `POST /v2/chat/messages/{opportunity_id}`: Send a message to the agent
- `GET /v2/chat/messages/{opportunity_id}`: Get message history
- `POST /v2/chat/transcribe`: Transcribe audio
- `POST /v2/chat/messages/create_opp`: Multi-turn opportunity creation agent
