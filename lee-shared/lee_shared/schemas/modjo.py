from pydantic import BaseModel, Field, ConfigDict
from typing import Optional

class ModjoWebhookData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    callId: int = Field(..., alias="callId")
    dealId: Optional[int] = Field(None, alias="dealId")


class ModjoWebhookPayload(BaseModel):
    event: str
    data: ModjoWebhookData
