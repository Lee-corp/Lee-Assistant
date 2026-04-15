from datetime import datetime

from pydantic import BaseModel


class ConversationBase(BaseModel):
    model: str
    conversation_start_date: datetime | None = None


class ConversationCreate(ConversationBase):
    pass


class ConversationRead(ConversationBase):
    id: str
    last_response_id: str | None = None
    last_message_timestamp: datetime | None = None
    created_at: datetime

    model_config = {"from_attributes": True}
