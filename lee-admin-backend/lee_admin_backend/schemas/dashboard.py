from datetime import date, datetime

from pydantic import BaseModel


class CostSummary(BaseModel):
    total_cost: float
    total_tokens: int
    total_input_tokens: int
    total_output_tokens: int
    total_conversations: int
    total_agent_runs: int
    avg_cost_per_conversation: float


class CostByModel(BaseModel):
    model_name: str
    total_cost: float
    total_tokens: int
    agent_run_count: int


class CostByUser(BaseModel):
    user_id: str
    user_name: str
    total_cost: float
    total_tokens: int
    conversation_count: int


class CostByDay(BaseModel):
    date: date
    total_cost: float
    total_tokens: int
    conversation_count: int
    agent_run_count: int


class CostDashboardResponse(BaseModel):
    summary: CostSummary
    by_model: list[CostByModel]
    top_users: list[CostByUser]
    by_day: list[CostByDay]
