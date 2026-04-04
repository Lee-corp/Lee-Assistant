from datetime import datetime

from pydantic import BaseModel


class AdminUserRead(BaseModel):
    id: str
    first_name: str | None
    last_name: str | None
    organization_website: str | None
    sf_instance_url: str | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class AdminUserUpdate(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    organization_website: str | None = None
