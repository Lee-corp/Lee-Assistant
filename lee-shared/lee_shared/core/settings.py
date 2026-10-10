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
        return f"postgresql://{self.username}:{self.password}@{self.host}:{self.port}/{self.name}"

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
    """Feature flags and limits for chat file attachments.

    Disabled by default — the whole attachments feature (routes + UI)
    can be turned on/off independently on backend and frontend.
    """
    enabled: bool = False
    max_files: int = 5
    max_file_size_mb: int = 10
    allowed_extensions: str = (
        "txt,md,csv,json,log,xml,html,htm,py,js,ts,tsx,jsx,yaml,yml,sql,pdf"
    )
    max_extract_chars_per_file: int = 30_000
    max_extract_chars_total: int = 80_000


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
