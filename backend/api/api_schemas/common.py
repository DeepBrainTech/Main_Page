from typing import Any, Dict, Optional
from pydantic import BaseModel


class APIResponse(BaseModel):
    """通用 API 响应"""

    success: bool
    message: str
    data: Optional[Dict[str, Any]] = None
