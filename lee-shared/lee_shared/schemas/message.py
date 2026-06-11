from datetime import datetime
from enum import Enum
from typing import Any, Literal, Optional
from uuid import UUID

from pydantic import BaseModel


class MessageRole(str, Enum):
    user = "user"
    assistant = "assistant"


class MessageCreate(BaseModel):
    role: MessageRole
    content: str


class MessageRead(BaseModel):
    id: str
    role: MessageRole
    content: str | None
    conversation_id: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class EventMessageRead(BaseModel):
    id: str
    role: Literal["event"] = "event"
    content: str | None = None
    conversation_id: str | None = None
    created_at: datetime
    reminder_title: str
    reminder_description: str | None = None
    reminder_date: datetime
    dismissed_at: datetime | None = None

    model_config = {"from_attributes": True}


class AgentRun(BaseModel):
    id: UUID
    message_id: UUID
    agent_name: str
    model_name: str
    output: str
    input_tokens: int
    output_tokens: int
    total_tokens: int
    cost: float | None = None
    duration_ms: int
    created_at: datetime | None = None

    model_config = {"from_attributes": True}


class AgentRunMessage(BaseModel):
    id: UUID
    agent_run_id: UUID
    kind: Literal["request", "response"]
    message_json: Any = None
    seq: int

    model_config = {"from_attributes": True}
