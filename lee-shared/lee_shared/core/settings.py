from typing import Optional, Literal, Union, List
from pydantic import BaseModel
from pydantic_settings import BaseSettings, SettingsConfigDict


class DBSettings(BaseModel):
    host: str
    port: int = 5432
    username: str
    password: str
    name: str

    @property
    def sync_url(self) -> str:
        return f"postgresql+psycopg://{self.username}:{self.password}@{self.host}:{self.port}/{self.name}"

    def __str__(self) -> str:
        return f"postgresql+asyncpg://{self.username}:{self.password}@{self.host}:{self.port}/{self.name}"


class LLMSettings(BaseModel):
    api_key: str


class PromptSettings(BaseModel):
    single_opp: str
    create_opp: str


class SessionSettings(BaseModel):
    secret: str
    max_age: int = 864000


class SalesforceSettings(BaseModel):
    client_id: str
    client_secret: str
    redirect_uri: str


class EmailSettings(BaseModel):
    token_path: str = "token.json"
    from_address: str = "Lee Agent <noreply@lee-agent.com>"


class GoogleOAuthSettings(BaseModel):
    credentials_path: str = "google_oauth_credentials.json"


class ChatAttachmentsSettings(BaseModel):
    """Limits for chat file attachments.

    Availability is governed by the ``attachments`` integration (global admin
    flag + the user's own preference); only the file limits live here.
    """
    max_files: int = 5
    max_file_size_mb: int = 10
    allowed_extensions: str = (
        "txt,md,csv,json,log,xml,html,htm,py,js,ts,tsx,jsx,yaml,yml,sql,pdf"
    )
    max_extract_chars_per_file: int = 30_000
    max_extract_chars_total: int = 80_000


class McpSettings(BaseModel):
    """Settings for the remote MCP server that exposes opportunity context.

    Availability is governed by the ``mcp`` integration (global admin flag +
    the user's own preference); these values only configure transport and auth.
    """

    enabled: bool = False
    # Full public URL the MCP endpoint is reachable at, including the mount path
    # (e.g. ``https://api.example.com/v2/mcp``). Used for OAuth discovery.
    public_base_url: str | None = None
    # Secret used by the OAuth proxy to sign the JWTs it issues to MCP clients.
    jwt_signing_key: str | None = None
    # Upstream (Google) OAuth app used to authenticate the human behind a client.
    google_client_id: str | None = None
    google_client_secret: str | None = None
    # Comma-separated scope list requested from the upstream provider.
    required_scopes: str = "openid,email"
    # Optional comma-separated redirect-URI/host patterns for DCR clients.
    allowed_redirect_hosts: str | None = None
    # Optional JSON map of static bearer tokens -> claims for local development
    # (e.g. {"dev-token": {"email": "user@example.com", "scopes": ["openid"]}}).
    dev_tokens: str | None = None
    # Context-size guards.
    max_context_chars: int = 60_000
    max_transcript_messages: int = 200


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_nested_delimiter='_', env_nested_max_split=1
    )

    app_env: Literal['dev', 'prod'] = 'dev'
    version: str = "local"

    db: DBSettings

    llm: LLMSettings

    prompt: PromptSettings

    session: SessionSettings

    salesforce: SalesforceSettings

    email: EmailSettings = EmailSettings()

    google_oauth: GoogleOAuthSettings = GoogleOAuthSettings()

    chat_attachments: ChatAttachmentsSettings = ChatAttachmentsSettings()

    mcp: McpSettings = McpSettings()

    logfire_token: Optional[str] = None

    app_url: str = "http://localhost:8000/v2"

    admin_frontend_url: str = "http://localhost:3003"

    modjo_secrets_path: str = "modjo_keys.json"


default_settings = {
    "prompt": {
        "single_opp": "",
        "create_opp": "",
    }
}
