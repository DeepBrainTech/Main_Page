"""Paid membership invoice rewards are atomic and replay-safe."""

import os
import asyncio
import unittest
from datetime import datetime, timezone
from uuid import UUID
from fastapi import HTTPException
from jose import jwt
from types import SimpleNamespace
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

with patch.dict(os.environ, {"DATABASE_URL": "sqlite:///membership-test-bootstrap-unused.db"}):
    from models import AssetTransaction, CommerceOperation, GamePurchase, User, UserNotification, UserRewards
    from models import MembershipRewardGrant, MembershipTermination
    from services.membership_rewards import (
        grant_membership_payment_rewards, grant_trial_rewards, release_due_rewards, cancel_future_grants,
        sync_reward_upgrade,
    )
    from services.game_purchases import pending_inventory_deliveries, acknowledge_inventory_delivery, purchase_inventory_delivery
    from services.stripe_events import stripe_webhook
    from services.subscriptions import _resolve_user_for_invoice, billing_status


class MembershipPaymentRewardTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        for model in (User, UserRewards, AssetTransaction, UserNotification, GamePurchase, CommerceOperation, MembershipRewardGrant, MembershipTermination):
            model.__table__.create(self.engine)
        self.db = Session(self.engine)
        self.user = User(id=1, username="membership-test", email="member@example.test", membership_plan="free")
        self.db.add(self.user)
        self.db.commit()
        self.prices = patch("services.membership_rewards.price_id_index", return_value={
            "price_plus": ("plus", "monthly"),
            "price_pro": ("pro", "monthly"),
            "price_elite": ("elite", "annual"),
            "price_premium": ("premium", "annual"),
        })
        self.prices.start()
        self.addCleanup(self.prices.stop)

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_full_trial_then_full_payment_for_each_tier(self):
        for uid, (plan, coins, flowers) in enumerate((
            ("plus", 5000, 10), ("pro", 7500, 20), ("premium", 10000, 35), ("elite", 15000, 50)
        ), 2):
            user = User(id=uid, username=plan, email=plan + "@example.test", membership_plan=plan)
            self.db.add(user)
            self.db.commit()
            for _ in range(2):
                grant_trial_rewards(self.db, uid, plan)
                self.db.commit()
            balance = self.db.query(UserRewards).filter_by(user_id=uid).one()
            self.assertEqual((balance.coins, balance.flowers, balance.diamonds), (coins, flowers, 0))
            for _ in range(2):
                grant_membership_payment_rewards(self.db, user, self.invoice("in_" + plan, plan))
                self.db.commit()
            self.assertEqual((balance.coins, balance.flowers, balance.diamonds), (2 * coins, 2 * flowers, 0))

    def test_upgrade_pays_difference_and_extends_schedule_only_once(self):
        anchor = datetime(2032, 1, 31, 10, tzinfo=timezone.utc)
        invoice = self.invoice(subscription="sub_1")
        invoice["lines"]["data"][0]["period"] = {"start": int(anchor.timestamp())}
        self.grant(invoice)
        for _ in range(2):
            sync_reward_upgrade(self.db, 1, "sub_1", "premium", True, datetime(2032, 2, 2),
                                datetime(2033, 2, 2), datetime(2032, 2, 2))
            self.db.commit()
        self.assertEqual(self.db.query(MembershipRewardGrant).filter_by(plan="premium").count(), 12)
        self.assertEqual(self.db.query(GamePurchase).count(), 60)
        self.assertEqual(self.db.query(GamePurchase).filter_by(available_at=datetime(2032, 2, 2)).count(), 0)
        self.assertEqual(self.db.query(GamePurchase).filter_by(available_at=datetime(2032, 3, 2)).count(), 5)
        balance = self.db.query(UserRewards).one()
        self.assertEqual((balance.coins, balance.flowers, balance.diamonds), (10000, 35, 0))
        self.assertEqual(self.db.query(AssetTransaction).count(), 2)

    def test_upgrade_reconciles_legacy_passes_and_terminal_event_blocks_replay(self):
        anchor = datetime(2032, 1, 31, 10, tzinfo=timezone.utc)
        invoice = self.invoice(plan="premium", subscription="sub_one")
        invoice["lines"]["data"][0]["period"] = {"start": int(anchor.timestamp())}
        self.grant(invoice)
        self.db.query(GamePurchase).update({GamePurchase.membership_invoice_id: None})
        self.db.commit()
        for _ in range(2):
            sync_reward_upgrade(self.db, 1, "sub_one", "elite", True, datetime(2032, 1, 31, 10),
                                datetime(2033, 1, 31, 10), datetime(2032, 3, 10))
            self.db.commit()
        rows = self.db.query(GamePurchase).order_by(GamePurchase.available_at).all()
        self.assertEqual(len(rows), 5 + 11 * 10)
        self.assertEqual(rows[4].available_at, datetime(2032, 1, 31, 10))
        self.assertEqual(rows[14].available_at, datetime(2032, 2, 29, 10))
        self.assertEqual(rows[15].available_at, datetime(2032, 3, 31, 10))
        cancel_future_grants(self.db, 1, "sub_other", datetime(2032, 2, 1))
        self.assertFalse(any(p.canceled_at for p in rows))
        for _ in range(2):
            cancel_future_grants(self.db, 1, "sub_one", datetime(2032, 3, 31, 10))
            self.db.commit()
        self.assertEqual(self.db.query(GamePurchase).filter_by(canceled_at=None).count(), 15)
        game = "online-chess"
        canceled_id = UUID(rows[-1].request_id)
        with patch.dict(os.environ, {"ONLINE_CHESS_JWT_SECRET": "test-chess-only",
                                     "ONLINE_CHESS_JWT_AUD": game, "ONLINE_CHESS_JWT_ISS": "main-portal"}), \
                patch("services.game_purchases.datetime") as clock:
            clock.utcnow.return_value = datetime(2035, 1, 1)
            self.assertEqual(len(pending_inventory_deliveries(self.db, 1, game)["deliveries"]), 15)
            with self.assertRaises(HTTPException):
                purchase_inventory_delivery(self.db, 1, "online_chess_analysis_access", game, canceled_id)
            with self.assertRaises(HTTPException):
                acknowledge_inventory_delivery(self.db, 1, canceled_id, game)

    def test_late_paid_invoice_cannot_restore_terminated_months(self):
        anchor = datetime(2026, 1, 1, tzinfo=timezone.utc)
        invoice = self.invoice(plan="premium", subscription="sub_closed")
        invoice["lines"]["data"][0]["period"] = {"start": int(anchor.timestamp())}
        cancel_future_grants(self.db, 1, "sub_closed", datetime(2026, 2, 1))
        self.db.commit()
        self.grant(invoice)
        self.assertEqual(self.db.query(GamePurchase).count(), 5)
        self.assertEqual(self.db.query(MembershipRewardGrant).count(), 1)

    @patch.dict(os.environ, {"ONLINE_CHESS_JWT_SECRET": "test-chess-only",
                             "ONLINE_CHESS_JWT_AUD": "online-chess", "ONLINE_CHESS_JWT_ISS": "main-portal"})
    def test_incremental_upgrades_preserve_claimed_passes(self):
        self.grant(self.invoice(subscription="sub_one"))
        row = self.db.query(MembershipRewardGrant).one()
        claimed = UUID(self.db.query(GamePurchase).first().request_id)
        acknowledge_inventory_delivery(self.db, 1, claimed, "online-chess")
        for plan, count in (("pro", 3), ("premium", 5), ("elite", 10), ("elite", 10)):
            sync_reward_upgrade(self.db, 1, "sub_one", plan, False, row.due_at, row.ends_at, row.due_at)
            self.db.commit()
            self.assertEqual(self.db.query(GamePurchase).count(), count)
            pending = pending_inventory_deliveries(self.db, 1, "online-chess")["deliveries"]
            self.assertEqual(len(pending), count - 1)
            self.assertNotIn(str(claimed), [entry["purchase_id"] for entry in pending])

    def test_annual_catch_up_and_cancel(self):
        anchor = datetime(2032, 1, 31, 10, tzinfo=timezone.utc)
        invoice = self.invoice(plan="premium", subscription="sub_1")
        invoice["lines"]["data"][0]["period"] = {"start": int(anchor.timestamp())}
        self.grant(invoice)
        self.grant({**invoice, "id": "other_same_cycle"})
        self.assertEqual(self.db.query(MembershipRewardGrant).count(), 12)
        with patch("services.membership_rewards.SessionLocal", side_effect=lambda: Session(self.engine)):
            release_due_rewards(datetime(2032, 2, 29, 9))
            self.assertEqual(self.db.query(UserRewards).one().coins, 10000)
            for _ in range(2):
                release_due_rewards(datetime(2032, 3, 31, 10))
            cancel_future_grants(self.db, 1, "sub_1", datetime(2032, 4, 1))
            self.db.commit()
            release_due_rewards(datetime(2033, 2, 1))
        balance = self.db.query(UserRewards).one()
        self.assertEqual((balance.coins, balance.flowers, balance.diamonds), (30000, 105, 0))
        self.assertEqual(self.db.query(AssetTransaction).count(), 3)

    def invoice(self, invoice_id="in_first", plan="plus", **overrides):
        return {
            "id": invoice_id,
            "status": "paid",
            "amount_paid": 499,
            "billing_reason": "subscription_create",
            "lines": {"data": [{"price": {"id": "price_" + plan}}]},
            **overrides,
        }

    def grant(self, invoice):
        grant_membership_payment_rewards(self.db, self.user, invoice)
        self.db.commit()

    def test_monthly_and_annual_pass_counts_and_month_end_anchor(self):
        anchor = datetime(2028, 1, 31, 10, tzinfo=timezone.utc)
        for plan, count, months in (("plus", 2, 1), ("pro", 3, 1), ("premium", 5, 12), ("elite", 10, 12)):
            invoice = self.invoice(plan, plan)
            invoice["lines"]["data"][0]["period"] = {"start": int(anchor.timestamp())}
            before = self.db.query(GamePurchase).count()
            self.grant(invoice)
            self.grant(invoice)
            rows = self.db.query(GamePurchase).order_by(GamePurchase.id).offset(before).all()
            self.assertEqual(len(rows), count * months)
            self.assertEqual(len({row.request_id for row in rows}), len(rows))
            if months == 12:
                self.assertEqual(rows[count].available_at, datetime(2028, 2, 29, 10))
                self.assertEqual(rows[count * 2].available_at, datetime(2028, 3, 31, 10))

    def test_signed_free_delivery_recovery_and_no_early_access(self):
        game = "online-chess"
        item = "online_chess_analysis_access"
        self.grant(self.invoice(plan="premium"))
        future = self.db.query(GamePurchase).order_by(GamePurchase.id).offset(5).first()
        with self.assertRaises(HTTPException):
            purchase_inventory_delivery(self.db, 1, item, game, UUID(future.request_id))
        with self.assertRaises(HTTPException):
            acknowledge_inventory_delivery(self.db, 1, UUID(future.request_id), game)
        with patch.dict(os.environ, {"ONLINE_CHESS_JWT_SECRET": "test-chess-only",
                                     "ONLINE_CHESS_JWT_AUD": game, "ONLINE_CHESS_JWT_ISS": "main-portal"}):
            def pending(uid=1):
                return pending_inventory_deliveries(self.db, uid, game)["deliveries"]

            self.assertEqual(pending(2), [])
            deliveries = pending()
            self.assertEqual(len(deliveries), 5)
            first = deliveries[0]
            claims = jwt.decode(first["grant_token"], "test-chess-only", algorithms=["HS256"],
                                audience=game, issuer="main-portal")
            self.assertEqual(claims["purpose"], "online-chess-inventory")
            self.assertEqual(claims["user_id"], 1)
            self.assertEqual(claims["grants"], {item: 1})
            self.assertEqual(claims["item_id"], item)
            self.assertEqual(claims["cost"], {"coins": 0, "flowers": 0, "diamonds": 0})
            self.assertEqual(pending()[0]["purchase_id"], first["purchase_id"])
            for _ in range(2):
                acknowledge_inventory_delivery(self.db, 1, UUID(first["purchase_id"]), game)
            self.assertEqual(len(pending()), 4)
            with patch("services.game_purchases.datetime") as clock:
                clock.utcnow.return_value = future.available_at
                self.assertEqual(len(pending()), 9)

    def test_initial_and_each_renewal_grant_once_per_invoice(self):
        for plan, amount in (("plus", 5000), ("premium", 10000)):
            for reason in ("subscription_create", "subscription_cycle"):
                invoice = self.invoice(plan + reason, plan, billing_reason=reason)
                self.grant(invoice)
                self.grant(invoice)
        self.assertEqual(self.db.query(UserRewards).one().coins, 30000)
        self.assertEqual(self.db.query(AssetTransaction).count(), 4)

    def test_trial_zero_value_failed_manual_and_plan_change_invoices_do_not_grant(self):
        for overrides in (
            {"amount_paid": 0}, {"status": "open"},
            {"billing_reason": "manual"}, {"billing_reason": "subscription_update"},
        ):
            self.grant(self.invoice(**overrides))
        self.assertEqual(self.db.query(GamePurchase).count(), 0)
        self.assertEqual(self.db.query(AssetTransaction).count(), 0)

    def test_invoice_price_wins_over_current_membership_and_supports_new_price_shape(self):
        self.user.membership_plan = "plus"
        self.grant(self.invoice(lines={"data": [{
            "pricing": {"price_details": {"price": "price_premium"}},
        }]}))
        self.assertEqual(self.db.query(UserRewards).one().coins, 10000)

    def test_unknown_prices_and_prorations_do_not_grant(self):
        for line in (
            {"price": {"id": "unrelated_price"}},
            {"price": {"id": "price_plus"}, "proration": True},
            {"price": {"id": "price_plus"}, "parent": {"subscription_item_details": {"proration": True}}},
        ):
            self.grant(self.invoice(lines={"data": [line]}))
        self.assertEqual(self.db.query(AssetTransaction).count(), 0)

    def test_rollback_allows_safe_retry_without_losing_reward(self):
        grant_membership_payment_rewards(self.db, self.user, self.invoice())
        self.db.rollback()
        self.assertEqual(self.db.query(GamePurchase).count(), 0)
        self.assertEqual(self.db.query(AssetTransaction).count(), 0)
        self.grant(self.invoice())
        self.assertEqual(self.db.query(UserRewards).one().coins, 5000)
        self.assertEqual(self.db.query(AssetTransaction).count(), 1)

    def test_paginated_invoice_uses_full_line_items(self):
        with patch("services.membership_rewards.stripe.Invoice.list_lines") as lines:
            lines.return_value.auto_paging_iter.return_value = [{"price": "price_plus"}]
            self.grant(self.invoice(lines={"data": [], "has_more": True}))
            lines.assert_called_once_with("in_first", limit=100)
        self.assertEqual(self.db.query(UserRewards).one().coins, 5000)

    def test_paid_webhook_grants_initial_payment_and_renewal_without_duplicate_credit(self):
        async def body():
            return b"test-webhook"

        request = SimpleNamespace(body=body, headers={"stripe-signature": "test"})
        with (
            patch("services.stripe_events.get_stripe_webhook_secret", return_value="test"),
            patch("services.stripe_events._stripe_configure"),
            patch("services.stripe_events._resolve_user_for_invoice", return_value=self.user),
            patch("services.stripe_events.create_user_notification"),
            patch("services.stripe_events.stripe.Webhook.construct_event") as construct,
        ):
            for reason in ("subscription_create", "subscription_cycle"):
                for retry in range(2):
                    construct.return_value = {
                        "id": f"evt_{reason}_{retry}", "type": "invoice.paid",
                        "data": {"object": self.invoice(reason, billing_reason=reason)},
                    }
                    asyncio.run(stripe_webhook(request, self.db))
        self.assertEqual(self.db.query(UserRewards).one().coins, 10000)
        self.assertEqual(self.db.query(AssetTransaction).count(), 2)
        self.assertEqual(self.db.query(GamePurchase).count(), 4)

    def test_new_invoice_subscription_shape_resolves_user_before_checkout_event(self):
        self.user.stripe_subscription_id = "sub_member"
        self.db.commit()
        invoice = {"parent": {"subscription_details": {"subscription": "sub_member"}}}
        self.assertEqual(_resolve_user_for_invoice(self.db, invoice).id, self.user.id)

    def test_billing_status_recovers_membership_before_checkout_webhook(self):
        self.user.stripe_customer_id = "cus_member"
        self.user.membership_trial_used = True
        self.db.commit()
        subscription = SimpleNamespace(
            id="sub_member", status="active", customer="cus_member", schedule=None,
            metadata={"user_id": str(self.user.id)}, current_period_end=2000000000,
            cancel_at_period_end=False,
        )
        with (
            patch("services.subscriptions.is_stripe_billing_configured", return_value=True),
            patch("services.subscriptions._stripe_configure"),
            patch("services.subscriptions._user_eligible_for_membership_trial", return_value=False),
            patch("services.subscription_state._resolve_plan_from_subscription", return_value=("plus", "monthly")),
            patch("services.subscriptions.stripe.Subscription.list") as subscriptions,
            patch("services.subscriptions.stripe.Subscription.retrieve", return_value=subscription),
        ):
            subscriptions.return_value.auto_paging_iter.return_value = [subscription]
            result = asyncio.run(billing_status(self.user, self.db))
        self.assertEqual(self.user.membership_plan, "plus")
        self.assertEqual(self.user.stripe_subscription_id, "sub_member")
        self.assertTrue(result.data["has_stripe_subscription"])

    def test_billing_status_does_not_adopt_another_users_subscription(self):
        self.user.stripe_customer_id = "cus_member"
        self.user.membership_trial_used = True
        self.db.commit()
        with (
            patch("services.subscriptions.is_stripe_billing_configured", return_value=True),
            patch("services.subscriptions._stripe_configure"),
            patch("services.subscriptions._user_eligible_for_membership_trial", return_value=False),
            patch("services.subscriptions.stripe.Subscription.list") as subscriptions,
        ):
            subscriptions.return_value.auto_paging_iter.return_value = [SimpleNamespace(
                status="active", metadata={"user_id": "999"},
            )]
            result = asyncio.run(billing_status(self.user, self.db))
        self.assertEqual(self.user.membership_plan, "free")
        self.assertFalse(result.data["has_stripe_subscription"])


if __name__ == "__main__":
    unittest.main()
