from typing import Generic, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class AdminListResponse(BaseModel, Generic[T]):
    data: list[T]
    total: int
    limit: int
    offset: int
