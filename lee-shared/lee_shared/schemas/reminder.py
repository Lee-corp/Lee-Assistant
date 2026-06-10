from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel


class ReminderCreate(BaseModel):
    opportunity_id: str
    title: str
    description: str
    date: str  # ISO date string "YYYY-MM-DD" or "YYYY-MM-DDTHH:MM:SS"


class ReminderRead(BaseModel):
    id: str
    user_id: str
    opportunity_id: str
    title: str
    description: str
    reminder_date: datetime
    is_dismissed: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ReminderWithOpportunity(ReminderRead):
    """ReminderRead enriched with a nested opportunity summary."""
    opportunity: "OpportunitySummary | None" = None


class OpportunitySummary(BaseModel):
    id: str
    name: str
    client_name: str | None = None
    amount: Decimal | None = None
    probability: int | None = None

    model_config = {"from_attributes": True}


# Resolve forward ref
ReminderWithOpportunity.model_rebuild()
