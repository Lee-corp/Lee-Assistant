from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from lee_shared.schemas.user import UserRead


class SystemPromptBase(BaseModel):
    name: str
    version: str
    content: str
    change_notes: str | None = None
    is_active: bool = False
    bump: Literal['patch', 'minor', 'major'] | None = None


class SystemPromptCreate(BaseModel):
    name: str
    content: str
    bump: Literal['patch', 'minor', 'major']
    change_notes: str | None = None
    is_active: bool = False
    # TODO: replace is_active with assigned_instances support
    # assigned_instances: list[str] = []


class SystemPromptRead(SystemPromptBase):
    id: str
    author: UserRead | None = None
    created_at: datetime
    # TODO: replace is_active with assigned_instances in response

    model_config = {"from_attributes": True}
