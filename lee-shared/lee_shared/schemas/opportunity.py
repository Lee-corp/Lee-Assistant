from datetime import datetime
from decimal import Decimal
from enum import Enum
from typing import Annotated, Any, Generic, TypeVar

from pydantic import BaseModel, BeforeValidator, field_validator

from lee_shared.models import SalesForceOpportunityType


ToLower = BeforeValidator(lambda v: v.lower() if isinstance(v, str) else v)


class OpportunitySortField(str, Enum):
    name = "name"
    close_date = "closeDate"
    amount = "amount"
    stage = "stage"
    creation_date = "creationDate"
    probability = "probability"


class _SortOrder(str, Enum):
    asc = "asc"
    desc = "desc"
SortOrder = Annotated[_SortOrder, ToLower]


class OpportunityBase(BaseModel):
    source_id: str | None = None
    name: str
    description: str
    stage: str | None = None
    client_name: str | None = None
    close_date: datetime | None = None
    link: str | None = None
    amount: Decimal | None = None
    type: SalesForceOpportunityType | None = None
    probability: int | None = None
    lead_source: str | None = None
    meddic_analysis: str | None = None
    modjo_deal_id: str | None = None
    has_modjo_calls: bool = False
    creation_date: datetime | None = None

    @field_validator("close_date", "creation_date", mode="before")
    @classmethod
    def _strip_timezone(cls, v: Any) -> Any:
        if isinstance(v, datetime) and v.tzinfo is not None:
            return v.replace(tzinfo=None)
        return v


class OpportunityCreate(OpportunityBase):
    raw_data: dict | None = None


class UpdateOpportunityDto(BaseModel):
    name: str | None = None
    description: str | None = None
    stage: str | None = None
    client_name: str | None = None
    close_date: datetime | None = None
    amount: Decimal | None = None
    type: SalesForceOpportunityType | None = None
    probability: int | None = None
    lead_source: str | None = None
    meddic_analysis: str | None = None


class OpportunityRead(OpportunityBase):
    id: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class OpportunityWithMessageCount(OpportunityRead):
    message_count: int = 0


class GetOpportunitiesQuery(BaseModel):
    cursor: str | None = None
    limit: int | None = None
    search: str | None = None
    only_mine: bool | None = None
    only_closed: bool | None = None
    only_open: bool | None = None
    only_won: bool | None = None
    only_discussed: bool | None = None
    only_modjo_synced: bool | None = None
    only_modjo_calls_available: bool | None = None
    sort_by: OpportunitySortField | None = None
    sort_order: SortOrder | None = None


T = TypeVar("T")


class PaginatedResponse(BaseModel, Generic[T]):
    data: list[T]
    next_cursor: str | None = None
    has_more: bool
    total: int


class UserOpportunityRead(BaseModel):
    user_id: str
    opportunity_id: str
    conversation_id: str | None = None
    is_deleted_from_source: bool
    is_owner: bool

    model_config = {"from_attributes": True}


class OpportunityRawDataRead(BaseModel):
    id: str
    source_id: str
    synced_at: datetime
    raw_data: dict[str, Any]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
