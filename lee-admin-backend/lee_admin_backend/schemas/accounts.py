from datetime import datetime

from pydantic import BaseModel, Field

from .users import AdminUserRead


class AdminAccountRead(BaseModel):
    id: str
    username: str
    user_id: str | None
    user: AdminUserRead | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class AdminAccountCreate(BaseModel):
    username: str
    password: str = Field(min_length=6, max_length=100)
    first_name: str
    last_name: str
    organization_website: str | None = None


class AdminAccountUpdate(BaseModel):
    username: str | None = None
