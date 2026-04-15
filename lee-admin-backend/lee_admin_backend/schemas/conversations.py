from datetime import datetime

from pydantic import BaseModel

from lee_admin_backend.schemas.agent_runs import AdminAgentRunRead, AdminAgentRunMessageRead


class AdminConversationRead(BaseModel):
    id: str
    model: str
    conversation_start_date: datetime | None = None
    last_response_id: str | None = None
    last_message_timestamp: datetime | None = None
    created_at: datetime
    message_count: int = 0

    model_config = {"from_attributes": True}


class AdminMessageWithRuns(BaseModel):
    id: str
    role: str
    content: str | None
    conversation_id: str | None
    created_at: datetime
    agent_runs: list[AdminAgentRunRead] = []

    model_config = {"from_attributes": True}


class AdminConversationDetail(BaseModel):
    id: str
    model: str
    conversation_start_date: datetime | None = None
    last_response_id: str | None = None
    last_message_timestamp: datetime | None = None
    created_at: datetime
    messages: list[AdminMessageWithRuns] = []

    model_config = {"from_attributes": True}
