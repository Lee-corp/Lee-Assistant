from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel

from lee_shared.models import SalesForceOpportunityType
from lee_shared.schemas.opportunity import OpportunityRead


class AdminOpportunityRead(OpportunityRead):
    """Extends the shared read schema with admin-visible fields."""
    source_id: str | None = None


class AdminOpportunityUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    stage: str | None = None
    client_name: str | None = None
    close_date: datetime | None = None
    link: str | None = None
    amount: Decimal | None = None
    type: SalesForceOpportunityType | None = None
    probability: int | None = None
    lead_source: str | None = None
    source_id: str | None = None
