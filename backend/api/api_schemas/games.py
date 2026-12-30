from datetime import datetime
from typing import Any, Dict, Optional
from uuid import UUID
from pydantic import BaseModel, Field


class GameConfigBase(BaseModel):
    """游戏配置基础模型"""

    game_name: str
    game_display_name: str
    description: Optional[str] = None
    db_type: str
    db_host: str
    db_port: int
    db_name: str
    db_user: str
    db_password: str
    game_url: Optional[str] = None
    is_active: bool = True


class GameConfigResponse(BaseModel):
    """游戏配置响应模型"""

    id: int
    game_name: str
    game_display_name: str
    description: Optional[str]
    db_type: str
    game_url: Optional[str]
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class GameAccessResponse(BaseModel):
    """游戏访问响应模型"""

    id: int
    game_id: int
    access_count: int
    last_access_at: Optional[datetime]
    first_access_at: datetime
    can_access: bool
    access_metadata: Dict[str, Any] = {}

    class Config:
        from_attributes = True


class GamePlayRecordIn(BaseModel):
    """Report first-time play for dashboard Games Played (no reward side effects)."""

    game_key: str = Field(..., min_length=1, max_length=100)


class QuestLevelCompletion(BaseModel):
    stars: int = Field(..., strict=True, ge=0, le=3)


class LeaderboardEntry(BaseModel):
    """排行榜单项"""

    rank: int
    user_id: int
    username: str
    score: int


class GamePurchaseRedeemIn(BaseModel):
    request_id: UUID
    target: str = Field(..., min_length=1, max_length=256)
