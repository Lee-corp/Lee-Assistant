from datetime import datetime

from pydantic import BaseModel, HttpUrl


class UserBase(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    organization_website: str | None = None


class UserCreate(UserBase):
    first_name: str
    last_name: str


class UserRead(UserBase):
    id: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class UserInfoResponse(BaseModel):
    id: str
    is_connected_to_sf: bool
    sf_instance_url: str | None = None
    org_id: str | None = None
    has_modjo_access: bool = False
    created_at: datetime
