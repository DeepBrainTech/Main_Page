from typing import Literal
from pydantic import BaseModel, Field


class MonkeyChatHistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=1200)


class MonkeyChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1200)
    locale: Literal["zh", "en"] = "zh"
    history: list[MonkeyChatHistoryItem] = []
