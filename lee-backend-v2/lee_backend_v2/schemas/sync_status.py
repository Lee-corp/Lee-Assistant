from datetime import datetime

from pydantic import BaseModel


class SyncStatusRead(BaseModel):
    id: str
    user_id: str
    status: str
    total_records: int
    saved_records: int
    current_batch: int
    total_batches: int
    error: str | None = None
    started_at: datetime
    completed_at: datetime | None = None
    updated_at: datetime

    model_config = {"from_attributes": True}
