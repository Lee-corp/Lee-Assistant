from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel


class AdminAgentRunMessageRead(BaseModel):
    id: UUID
    agent_run_id: UUID
    kind: Literal["request", "response"]
    message_json: str | None = None
    seq: int

    model_config = {"from_attributes": True}


class AdminAgentRunRead(BaseModel):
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


class AdminAgentRunDetail(AdminAgentRunRead):
    messages: list[AdminAgentRunMessageRead] = []
