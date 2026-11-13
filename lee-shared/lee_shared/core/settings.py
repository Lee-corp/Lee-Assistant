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


class KnowledgeBaseOAuthSettings(BaseModel):
    """Settings for OAuth connections to remote MCP knowledge bases.

    ``redirect_uri`` defaults to ``{app_url}/knowledge-base/oauth/callback``.
    ``encryption_key`` should be a Fernet key; when omitted, a key is derived
    from ``session.secret`` so existing deployments keep working.
    """

    redirect_uri: str | None = None
    encryption_key: str | None = None
    timeout_seconds: float = 20.0
    state_ttl_seconds: int = 600
    refresh_skew_seconds: int = 60


class McpSettings(BaseModel):
    """Settings for the remote MCP server that exposes opportunity context.

    Availability is controlled entirely from the admin app and each user's own
    preference via the ``mcp`` integration — there is no deploy-time switch. The
    public URL, upstream login, and token signing are reused from the global
    settings (``app_url``, ``google_oauth``, ``session.secret``); only a
    local-development token map lives here.
    """

    # JSON map of static bearer tokens -> claims for local development only
    # (e.g. {"dev-token": {"email": "user@example.com", "scopes": ["openid"]}}).
    dev_tokens: str | None = None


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

    knowledge_base_oauth: KnowledgeBaseOAuthSettings = KnowledgeBaseOAuthSettings()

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
