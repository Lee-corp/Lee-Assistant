from datetime import datetime

from pydantic import BaseModel

from lee_admin_backend.schemas.dashboard import CostByDay


class AdminUserRead(BaseModel):
    id: str
    first_name: str | None
    last_name: str | None
    organization_website: str | None
    sf_instance_url: str | None
    created_at: datetime
    updated_at: datetime
    conversation_count: int = 0
    total_cost: float = 0.0

    model_config = {"from_attributes": True}


class AdminUserUpdate(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    organization_website: str | None = None


class UserStatsSummary(BaseModel):
    conversation_count: int
    message_count: int
    total_cost: float
    total_tokens: int
    total_agent_runs: int
    avg_cost_per_conversation: float


class UserStatsResponse(BaseModel):
    summary: UserStatsSummary
    by_day: list[CostByDay]
