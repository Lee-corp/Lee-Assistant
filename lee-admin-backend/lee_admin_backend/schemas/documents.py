from pydantic import BaseModel


class AdminDocumentUpdate(BaseModel):
    document_type: str | None = None
    title: str | None = None
    content: str | None = None
    opportunity_id: str | None = None
    user_id: str | None = None
