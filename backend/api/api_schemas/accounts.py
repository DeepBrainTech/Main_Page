from datetime import date, datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field
from config.profile import USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH


def compute_age(birth: Optional[date]) -> Optional[int]:
    """根据出生日期计算年龄（周岁），未提供则返回 None"""
    if not birth:
        return None
    today = date.today()
    age = today.year - birth.year
    if (today.month, today.day) < (birth.month, birth.day):
        age -= 1
    return age


class UserBase(BaseModel):
    """用户基础模型"""

    username: str
    email: EmailStr


class UserCreate(UserBase):
    """创建用户模型"""

    username: str = Field(
        ..., min_length=USERNAME_MIN_LENGTH, max_length=USERNAME_MAX_LENGTH
    )
    password: str = Field(..., min_length=6, max_length=100)
    verification_code: str = Field(..., min_length=6, max_length=6)
    date_of_birth: Optional[date] = None  # Optional birth date for age analysis
    country: Optional[str] = Field(
        None, min_length=2, max_length=2
    )  # ISO 3166-1 alpha-2


class UserLogin(BaseModel):
    """用户登录模型"""

    username: str
    password: str


class UserResponse(UserBase):
    """用户响应模型

    Auth is carried by the cross-subdomain HttpOnly cookie set on /api/auth/*;
    no token fields are exposed in the body.
    """

    id: int
    is_active: bool
    is_superuser: bool
    created_at: datetime
    date_of_birth: Optional[date] = None
    country: Optional[str] = None
    avatar_url: Optional[str] = None
    age: Optional[int] = None  # Calculated from date_of_birth by the route
    membership_plan: str = "free"
    membership_expires_at: Optional[datetime] = None
    membership_billing_interval: Optional[str] = None
    membership_pending_plan: Optional[str] = None
    membership_pending_billing_interval: Optional[str] = None
    membership_pending_effective_at: Optional[datetime] = None
    stripe_customer_id: Optional[str] = None
    stripe_subscription_id: Optional[str] = None
    membership_trial_used: bool = False

    class Config:
        from_attributes = True


class CompleteProfileBody(BaseModel):
    """Google 用户补全资料：用户名、出生日期"""

    username: Optional[str] = Field(
        None, min_length=USERNAME_MIN_LENGTH, max_length=USERNAME_MAX_LENGTH
    )
    date_of_birth: Optional[date] = None
    country: Optional[str] = Field(
        None, min_length=2, max_length=2
    )  # ISO 3166-1 alpha-2


class GoogleTokenRequest(BaseModel):
    """Google 登录请求：前端传入 Google ID Token"""

    id_token: str = Field(..., min_length=1)
    remember_me: Optional[bool] = None


class SendVerificationCode(BaseModel):
    """发送验证码请求模型"""

    email: EmailStr
    language: Optional[str] = "zh"  # Email locale, defaulting to Chinese


class ResetPassword(BaseModel):
    """重置密码请求模型"""

    email: EmailStr
    verification_code: str = Field(..., min_length=6, max_length=6)
    new_password: str = Field(..., min_length=6, max_length=100)
