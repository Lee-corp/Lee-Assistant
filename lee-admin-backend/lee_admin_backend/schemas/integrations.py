from datetime import datetime

from pydantic import BaseModel


class AdminIntegrationStatus(BaseModel):
    key: str
    label: str
    description: str
    is_enabled: bool
    coming_soon: bool
    updated_by: str | None = None
    updated_at: datetime | None = None


class IntegrationFlagUpdate(BaseModel):
    enabled: bool
