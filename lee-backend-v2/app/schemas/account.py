from datetime import datetime

from pydantic import BaseModel


class AccountRead(BaseModel):
    id: str
    username: str
    user_id: str | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
