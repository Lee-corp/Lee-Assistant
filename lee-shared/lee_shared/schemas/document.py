from datetime import datetime

from pydantic import BaseModel


class DocumentBase(BaseModel):
    document_type: str
    title: str
    content: str


class DocumentCreate(DocumentBase):
    opportunity_id: str
    user_id: str


class DocumentRead(DocumentBase):
    id: int
    opportunity_id: str | None
    user_id: str | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
