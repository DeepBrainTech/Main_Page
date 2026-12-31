from typing import Literal, Optional
from config.stripe_billing import CoinBundleId, DiamondBundleId, MembershipPaidPlan
from pydantic import BaseModel, Field


class BillingCheckoutBody(BaseModel):
    plan: MembershipPaidPlan
    billing_interval: Literal["monthly", "annual"] = "monthly"
    locale: str = Field(default="en", min_length=2, max_length=5)


class BillingDiamondCheckoutBody(BaseModel):
    bundle_id: DiamondBundleId
    locale: str = Field(default="en", min_length=2, max_length=5)


class BillingCoinCheckoutBody(BaseModel):
    bundle_id: CoinBundleId
    locale: str = Field(default="en", min_length=2, max_length=5)


class BillingPortalBody(BaseModel):
    locale: str = Field(default="en", min_length=2, max_length=5)


class BillingChangeSubscriptionBody(BaseModel):
    """Switch paid tier or billing period on the existing Stripe subscription."""

    plan: MembershipPaidPlan
    billing_interval: Literal["monthly", "annual"] = "monthly"
    locale: str = Field(default="en", min_length=2, max_length=5)
    proration_date: Optional[int] = None


class BillingUpdatePaymentMethodBody(BaseModel):
    """Set a Stripe PaymentMethod from a confirmed SetupIntent as the subscription default."""

    payment_method_id: str = Field(..., min_length=3, max_length=255)
