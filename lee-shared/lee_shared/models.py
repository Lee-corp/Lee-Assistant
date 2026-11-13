from sqlalchemy.dialects.mysql import ENUM
import enum
import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    Numeric,
    String,
    Text,
    Float,
    Uuid,
    func, ARRAY,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, validates
import re


class Base(DeclarativeBase):
    pass


class UserRole(str, enum.Enum):
    user = "user"
    admin = "admin"


class OAuthProvider(str, enum.Enum):
    google = "google"


class TokenKind(str, enum.Enum):
    email_verification = "email_verification"
    password_reset = "password_reset"


class SalesForceOpportunityType(str, enum.Enum):
    NewCustomer = "New Customer"
    ExistingCustomerUpgrade = "Existing Customer - Upgrade"
    ExistingCustomerReplacement = "Existing Customer - Replacement"
    ExistingCustomerDowngrade = "Existing Customer - Downgrade"
    ChannelSale = "Channel Sale"
    Resale = "Resale"
    Renewal = "Renewal"
    AddOnBusiness = "Add-on Business"
    Expansion = "Expansion"
    Upsell = "Upsell"
    Downsell = "Downsell"
    Other = "Other"


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    org_id: Mapped[str | None] = mapped_column(UUID(as_uuid=False), ForeignKey("organizations.id"), nullable=True)
    first_name: Mapped[str | None] = mapped_column(String, nullable=True)
    last_name: Mapped[str | None] = mapped_column(String, nullable=True)
    organization_website: Mapped[str | None] = mapped_column(String, nullable=True)
    sf_connection_token: Mapped[str | None] = mapped_column(String, nullable=True)
    sf_connection_refresh: Mapped[str | None] = mapped_column(String, nullable=True)
    sf_instance_url: Mapped[str | None] = mapped_column(String, nullable=True)
    refresh_token: Mapped[str | None] = mapped_column(String, nullable=True)
    modjo_account_id: Mapped[str | None] = mapped_column(String, nullable=True)
    onboarding_completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())

    organization: Mapped["Organization"] = relationship(back_populates="users")
    opportunities: Mapped[list["UserOpportunity"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    account: Mapped["Account"] = relationship(back_populates="user")
    reminders: Mapped[list["Reminder"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    integration_settings: Mapped[list["UserIntegration"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    username: Mapped[str] = mapped_column(String, unique=True)
    email: Mapped[str] = mapped_column(String, unique=True, nullable=True)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    hashed_password: Mapped[str] = mapped_column(String)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=True)
    role: Mapped[UserRole] = mapped_column(
        Enum(UserRole, name="user_role"),
        nullable=False,
        server_default=UserRole.user.value,
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())

    user: Mapped["User"] = relationship(back_populates="account")
    oauth_accounts: Mapped[list["OAuthAccount"]] = relationship(back_populates="account", cascade="all, delete-orphan")
    verification_tokens: Mapped[list["VerificationToken"]] = relationship(back_populates="account", cascade="all, delete-orphan")

    @validates("email")
    def validate_email(self, key, value):
        if value is not None and not re.match(r"[^@]+@[^@]+\.[^@]+", str(value)):
            raise ValueError("Invalid email address")
        return value


class Opportunity(Base):
    __tablename__ = "opportunities"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    source_id: Mapped[str | None] = mapped_column(String, unique=True, nullable=True)
    name: Mapped[str] = mapped_column(String)
    description: Mapped[str] = mapped_column(String)
    stage: Mapped[str | None] = mapped_column(String, nullable=True)
    client_name: Mapped[str | None] = mapped_column(String, nullable=True)
    close_date: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    link: Mapped[str | None] = mapped_column(String, nullable=True)
    amount: Mapped[Decimal | None] = mapped_column(Numeric(precision=18, scale=2), nullable=True)
    type: Mapped[str | None] = mapped_column(String, nullable=True)
    probability: Mapped[int | None] = mapped_column(Integer, nullable=True)
    lead_source: Mapped[str | None] = mapped_column(String, nullable=True)
    meddic_analysis: Mapped[str | None] = mapped_column(Text, nullable=True)
    modjo_deal_id: Mapped[str | None] = mapped_column(String, nullable=True)
    creation_date: Mapped[datetime] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())

    raw_data: Mapped["OpportunityRawData"] = relationship(back_populates="opportunity", cascade="all, delete-orphan")
    users: Mapped[list["UserOpportunity"]] = relationship(back_populates="opportunity", cascade="all, delete-orphan")
    documents: Mapped[list["Document"]] = relationship(back_populates="opportunity")
    reminders: Mapped[list["Reminder"]] = relationship(back_populates="opportunity", cascade="all, delete-orphan")

    __table_args__ = (
        Index("IDX_opportunities_source_id", "source_id"),
    )


class UserOpportunity(Base):
    __tablename__ = "user_opportunities"

    user_id: Mapped[str] = mapped_column(UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    opportunity_id: Mapped[str] = mapped_column(UUID(as_uuid=False), ForeignKey("opportunities.id", ondelete="CASCADE"), primary_key=True)
    conversation_id: Mapped[str | None] = mapped_column(UUID(as_uuid=False), ForeignKey("conversation.id", ondelete="SET NULL"), unique=True, nullable=True)
    is_deleted_from_source: Mapped[bool] = mapped_column(Boolean, default=False)
    is_owner: Mapped[bool] = mapped_column(Boolean, default=False)

    user: Mapped["User"] = relationship(back_populates="opportunities")
    opportunity: Mapped["Opportunity"] = relationship(back_populates="users")
    conversation: Mapped["Conversation | None"] = relationship()

    __table_args__ = (
        Index("IDX_user_opportunities_opportunity_id", "opportunity_id"),
        Index("IDX_user_opportunities_user_deleted", "user_id", "is_deleted_from_source"),
    )


class Conversation(Base):
    __tablename__ = "conversation"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    conversation_start_date: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    model: Mapped[str] = mapped_column(String)
    last_response_id: Mapped[str | None] = mapped_column(String, nullable=True)
    last_message_timestamp: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    messages: Mapped[list["Message"]] = relationship(back_populates="conversation", cascade="all, delete-orphan")


class Message(Base):
    __tablename__ = "message"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    role: Mapped[str] = mapped_column(String)
    content: Mapped[str | None] = mapped_column(Text, nullable=True)
    conversation_id: Mapped[str | None] = mapped_column("conversationId", ForeignKey("conversation.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    conversation: Mapped["Conversation"] = relationship(back_populates="messages")


class ChatAttachment(Base):
    """A file attached to a chat message.

    Kept in its own table (instead of touching the `message` table) so the
    attachments feature stays fully decoupled and can be disabled without
    affecting existing chat persistence.
    """

    __tablename__ = "chat_attachments"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    message_id: Mapped[str] = mapped_column(ForeignKey("message.id"), nullable=False, index=True)
    conversation_id: Mapped[str] = mapped_column(ForeignKey("conversation.id"), nullable=False, index=True)
    filename: Mapped[str] = mapped_column(String)
    mime_type: Mapped[str | None] = mapped_column(String, nullable=True)
    size_bytes: Mapped[int] = mapped_column(Integer)
    # Text extracted from the file (what the agent actually sees), capped.
    extracted_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Raw bytes (capped by max_file_size_mb) so files can be re-served later.
    data: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    message: Mapped["Message"] = relationship()
    conversation: Mapped["Conversation"] = relationship()


class AgentRun(Base):
    __tablename__ = 'agent_run'

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    message_id = Column(Uuid, ForeignKey('message.id'), nullable=False, index=True)
    agent_name = Column(String(32), nullable=False)
    model_name = Column(String(128), nullable=False)
    output = Column(Text, nullable=False)
    input_tokens = Column(Integer, nullable=False)
    output_tokens = Column(Integer, nullable=False)
    total_tokens = Column(Integer, nullable=False)
    cost = Column(Float, nullable=True)          # pricing lookup can fail
    duration_ms = Column(Integer, nullable=False)
    created_at = Column(DateTime, server_default=func.now())


class AgentRunMessage(Base):
    __tablename__ = 'agent_run_message'
    __table_args__ = (
        Index("IX_agent_run_messages_run_seq", "agent_run_id", "seq"),
    )

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    agent_run_id = Column(Uuid, ForeignKey('agent_run.id'), nullable=False)
    kind = Column(String(16), nullable=False)   # 'request' or 'response'
    message_json = Column(Text, nullable=True)
    seq = Column(Integer, nullable=False)


class Document(Base):
    __tablename__ = "documents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    document_type: Mapped[str] = mapped_column(String)
    title: Mapped[str] = mapped_column(String)
    content: Mapped[str] = mapped_column(Text)
    opportunity_id: Mapped[str | None] = mapped_column(ForeignKey("opportunities.id"), nullable=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())

    opportunity: Mapped["Opportunity"] = relationship(back_populates="documents")
    created_by: Mapped["User"] = relationship()


class OpportunityRawData(Base):
    __tablename__ = "opportunity_raw_data"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    opportunity_id: Mapped[str] = mapped_column(UUID(as_uuid=False), ForeignKey("opportunities.id", ondelete="CASCADE"), unique=True)
    synced_at: Mapped[datetime] = mapped_column(DateTime)
    raw_data: Mapped[dict] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())

    opportunity: Mapped["Opportunity"] = relationship(back_populates="raw_data")


class Reminder(Base):
    __tablename__ = "reminders"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    user_id: Mapped[str] = mapped_column(UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"))
    opportunity_id: Mapped[str] = mapped_column(UUID(as_uuid=False), ForeignKey("opportunities.id", ondelete="CASCADE"))
    title: Mapped[str] = mapped_column(String)
    description: Mapped[str] = mapped_column(Text)
    reminder_date: Mapped[datetime] = mapped_column(DateTime)
    is_dismissed: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())

    user: Mapped["User"] = relationship(back_populates="reminders")
    opportunity: Mapped["Opportunity"] = relationship(back_populates="reminders")


class SystemPrompt(Base):
    __tablename__ = "system_prompts"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    name: Mapped[str] = mapped_column(String, nullable=False)
    version: Mapped[str] = mapped_column(String, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    author_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    change_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    # TODO: replace is_active with assigned_instances logic (many-to-many or JSON column)
    # assigned_instances: Mapped[list] = mapped_column(JSONB, server_default="[]")
    bump: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    author: Mapped["User"] = relationship()

    __table_args__ = (
        Index("IDX_system_prompts_name_version", "name", "version", unique=True),
    )


class SyncStatus(Base):
    __tablename__ = "sync_status"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    user_id: Mapped[str] = mapped_column(String)
    status: Mapped[str] = mapped_column(String, default="pending")
    total_records: Mapped[int] = mapped_column(Integer, default=0)
    saved_records: Mapped[int] = mapped_column(Integer, default=0)
    current_batch: Mapped[int] = mapped_column(Integer, default=0)
    total_batches: Mapped[int] = mapped_column(Integer, default=0)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())


class OrgFeatures(enum.Enum):
    Modjo = "modjo"
    KnowledgeBase = "knowledge_base"


class KnowledgeBaseProviderType(str, enum.Enum):
    mcp = "mcp"
    http_prompt = "http_prompt"


class IntegrationKey(str, enum.Enum):
    modjo = "modjo"
    ringover = "ringover"
    email = "email"
    attachments = "attachments"
    knowledge_base = "knowledge_base"
    mcp = "mcp"


class Organization(Base):
    __tablename__ = "organizations"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    name: Mapped[str] = mapped_column(String)
    email_suffixes: Mapped[list[str]] = mapped_column(ARRAY(String), default=[])
    website: Mapped[str] = mapped_column(String, nullable=True)
    features: Mapped[list[OrgFeatures]] = mapped_column(ARRAY(Enum(OrgFeatures)), default=[])

    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    users: Mapped[list["User"]] = relationship(back_populates="organization")


class OrganizationKnowledgeBase(Base):
    """A per-organization knowledge base integration.

    ``provider_type`` selects the adapter used to talk to the knowledge base:
    ``mcp`` for Model Context Protocol servers (their tools are exposed to the
    agent) or ``http_prompt`` for a plain HTTP endpoint driven by a prompt.
    ``config`` is provider-specific and intentionally schemaless so new
    providers can be added without migrations.
    """

    __tablename__ = "organization_knowledge_bases"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    org_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String, nullable=False)
    provider_type: Mapped[KnowledgeBaseProviderType] = mapped_column(
        Enum(KnowledgeBaseProviderType, name="knowledge_base_provider_type"),
        nullable=False,
    )
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    config: Mapped[dict] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())


class KnowledgeBaseOAuthClient(Base):
    """OAuth client registration for an MCP-backed knowledge base integration.

    One row per ``OrganizationKnowledgeBase``. The row holds either a
    dynamically registered public client (DCR) or the admin-provided static
    client credentials. Secrets are stored encrypted.
    """

    __tablename__ = "knowledge_base_oauth_clients"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    knowledge_base_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False),
        ForeignKey("organization_knowledge_bases.id", ondelete="CASCADE"),
        nullable=False,
    )
    server_url: Mapped[str] = mapped_column(String, nullable=False)
    issuer: Mapped[str | None] = mapped_column(String, nullable=True)
    authorization_endpoint: Mapped[str | None] = mapped_column(String, nullable=True)
    token_endpoint: Mapped[str | None] = mapped_column(String, nullable=True)
    registration_endpoint: Mapped[str | None] = mapped_column(String, nullable=True)
    revocation_endpoint: Mapped[str | None] = mapped_column(String, nullable=True)
    client_id: Mapped[str | None] = mapped_column(String, nullable=True)
    client_secret_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    token_endpoint_auth_method: Mapped[str] = mapped_column(String, default="none", server_default="none")
    scopes: Mapped[list[str]] = mapped_column(ARRAY(String), default=list)
    extra_authorization_params: Mapped[dict] = mapped_column(JSONB, default=dict)
    metadata_json: Mapped[dict] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())

    knowledge_base: Mapped["OrganizationKnowledgeBase"] = relationship()

    __table_args__ = (
        Index("uq_knowledge_base_oauth_clients_kb", "knowledge_base_id", unique=True),
    )


class KnowledgeBaseOAuthToken(Base):
    """A user's OAuth tokens for one MCP knowledge base integration."""

    __tablename__ = "knowledge_base_oauth_tokens"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    knowledge_base_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False),
        ForeignKey("organization_knowledge_bases.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    access_token_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    refresh_token_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    token_type: Mapped[str] = mapped_column(String, default="Bearer", server_default="Bearer")
    scopes: Mapped[list[str]] = mapped_column(ARRAY(String), default=list)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    resource: Mapped[str | None] = mapped_column(String, nullable=True)
    status: Mapped[str] = mapped_column(String, default="connected", server_default="connected")
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())

    knowledge_base: Mapped["OrganizationKnowledgeBase"] = relationship()

    __table_args__ = (
        Index("uq_knowledge_base_oauth_tokens_kb_user", "knowledge_base_id", "user_id", unique=True),
    )


class UserIntegration(Base):
    """Per-user enable/disable switch for an integration (e.g. Modjo).

    Absence of a row means the integration's registry default applies
    (enabled), so existing users keep today's behavior until they opt out.
    """

    __tablename__ = "user_integrations"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    user_id: Mapped[str] = mapped_column(UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    integration_key: Mapped[str] = mapped_column(String, nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())

    user: Mapped["User"] = relationship(back_populates="integration_settings")

    __table_args__ = (
        Index("uq_user_integrations_user_key", "user_id", "integration_key", unique=True),
    )


class IntegrationFlag(Base):
    """Global runtime switch for an integration, managed from the admin app.

    Absence of a row means the integration is enabled (fail-open), so the
    kill switch only writes when toggled and an empty table is harmless.
    """

    __tablename__ = "integration_flags"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    integration_key: Mapped[str] = mapped_column(String, nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))
    updated_by: Mapped[str | None] = mapped_column(String, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())

    __table_args__ = (
        Index("uq_integration_flags_key", "integration_key", unique=True),
    )


class OAuthAccount(Base):
    __tablename__ = "oauth_accounts"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    provider: Mapped[OAuthProvider] = mapped_column(
        Enum(OAuthProvider, name="oauth_provider"),
        nullable=False,
    )
    provider_account_id: Mapped[str] = mapped_column(String, nullable=False)
    account_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    account: Mapped["Account"] = relationship(back_populates="oauth_accounts")

    __table_args__ = (
        Index("idx_oauth_provider_account", "provider", "provider_account_id", unique=True),
    )


class VerificationToken(Base):
    __tablename__ = "verification_tokens"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, server_default=func.gen_random_uuid())
    account_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False
    )
    token_hash: Mapped[str] = mapped_column(String, nullable=False)
    kind: Mapped[TokenKind] = mapped_column(
        Enum(TokenKind, name="token_kind"),
        nullable=False,
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    account: Mapped["Account"] = relationship(back_populates="verification_tokens")
