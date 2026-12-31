from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, JSON, UniqueConstraint
from datetime import datetime
from database import Base


class StripeCheckoutFulfillment(Base):
    """Idempotency record for completed one-time Stripe Checkout sessions."""
    __tablename__ = "stripe_checkout_fulfillments"

    id = Column(Integer, primary_key=True, index=True)
    stripe_session_id = Column(String(255), unique=True, nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    kind = Column(String(50), nullable=False)
    amount = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class DiamondPurchaseBonus(Base):
    __tablename__ = "diamond_purchase_bonuses"
    __table_args__ = (UniqueConstraint("user_id", "tier_cents", "bonus_year"),)
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    tier_cents = Column(Integer, nullable=False)
    bonus_year = Column(Integer, nullable=False)
    base_amount = Column(Integer, nullable=False)
    bonus_amount = Column(Integer, nullable=False)
    stripe_session_id = Column(String(255), unique=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class AssetTransaction(Base):
    """Audit trail committed atomically with balance changes and fulfillment."""
    __tablename__ = "asset_transactions"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    source = Column(String(100), nullable=False)
    request_id = Column(String(255), nullable=True, index=True)
    changes = Column(JSON, nullable=False)
    balances = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class MembershipTermination(Base):
    """Cutoff for paid invoices delivered after the subscription ended."""
    __tablename__ = "membership_terminations"
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    subscription_id = Column(String(255), primary_key=True)
    ended_at = Column(DateTime, nullable=False)


class MembershipRewardGrant(Base):
    """One monthly wallet release per paid invoice installment or account trial."""
    __tablename__ = "membership_reward_grants"
    __table_args__ = (UniqueConstraint("user_id", "origin", "installment"),)
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    subscription_id = Column(String(255))
    origin = Column(String(255), nullable=False)
    installment = Column(Integer, nullable=False)
    plan = Column(String(32), nullable=False)
    due_at = Column(DateTime, nullable=False, index=True)
    ends_at = Column(DateTime, nullable=False)
    granted_at = Column(DateTime)
    canceled_at = Column(DateTime)


class CommerceOperation(Base):
    """Replayable inventory mutations scoped to an account and request UUID."""
    __tablename__ = "commerce_operations"
    __table_args__ = (UniqueConstraint("user_id", "request_id", name="uq_commerce_operation_request"),)
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    request_id = Column(String(36), nullable=False)
    operation = Column(String(100), nullable=False)
    payload = Column(JSON, nullable=False)
    result = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class GamePurchase(Base):
    """Idempotent game-specific purchases and scheduled membership grants."""
    __tablename__ = "game_purchases"
    __table_args__ = (UniqueConstraint("user_id", "request_id", name="uq_game_purchase_request"),)
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    request_id = Column(String(36), nullable=False)
    game_key = Column(String(100), nullable=False)
    product_id = Column(String(100), nullable=False)
    purpose = Column(String(100), nullable=False)
    target = Column(String(256), nullable=False)
    cost = Column(JSON, nullable=False)
    membership_invoice_id = Column(String(255), nullable=True)
    canceled_at = Column(DateTime, nullable=True)
    available_at = Column(DateTime, nullable=True)
    expires_at = Column(DateTime, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
