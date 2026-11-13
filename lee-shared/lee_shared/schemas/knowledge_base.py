from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from lee_shared.models import KnowledgeBaseProviderType


class KnowledgeBaseConfigBase(BaseModel):
    """Shared fields for a knowledge base integration configuration."""

    name: str
    provider_type: KnowledgeBaseProviderType
    enabled: bool = True
    config: dict[str, Any] = Field(default_factory=dict)


class KnowledgeBaseConfigCreate(KnowledgeBaseConfigBase):
    org_id: str


class KnowledgeBaseConfigUpdate(BaseModel):
    org_id: str | None = None
    name: str | None = None
    provider_type: KnowledgeBaseProviderType | None = None
    enabled: bool | None = None
    config: dict[str, Any] | None = None


class KnowledgeBaseConfigRead(KnowledgeBaseConfigBase):
    id: str
    org_id: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class KnowledgeBaseToolInfo(BaseModel):
    """A single tool exposed by a knowledge base provider (e.g. an MCP server)."""

    name: str
    description: str | None = None


class KnowledgeBaseDocument(BaseModel):
    """A snippet retrieved from a knowledge base."""

    title: str
    content: str
    source: str | None = None


class KnowledgeBaseRetrieveRequest(BaseModel):
    query: str


class KnowledgeBaseTestResult(BaseModel):
    ok: bool
    provider_type: str
    tools: list[KnowledgeBaseToolInfo] = Field(default_factory=list)
    sample: list[KnowledgeBaseDocument] = Field(default_factory=list)
    message: str | None = None
    error: str | None = None
