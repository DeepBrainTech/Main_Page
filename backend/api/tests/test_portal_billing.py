import os
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import patch

import stripe

from portal_case import PortalCase
from models import AssetTransaction, StripeCheckoutFulfillment, UserNotification, UserRewards
from services import subscriptions


class BillingTests(PortalCase):
    tables = (UserRewards, AssetTransaction, StripeCheckoutFulfillment, UserNotification)

    def setUp(self):
        super().setUp()
        self.user = self.sign_in()
        self.enterContext(patch.dict(os.environ, {
            "STRIPE_SECRET_KEY": "sk_test_local", "STRIPE_WEBHOOK_SECRET": "whsec_local",
            "STRIPE_PRICE_COINS_100": "price_coin", "STRIPE_PRICE_DIAMONDS_10": "price_gem",
            "STRIPE_PRICE_PLUS_MONTHLY": "price_plus", "STRIPE_PRICE_PREMIUM_ANNUAL": "price_premium",
        }))
        self.enterContext(patch.object(stripe, "api_key", None))
        self.enterContext(patch("utils.notification_events._publisher"))

    def test_checkout_metadata_and_return_urls(self):
        with patch("services.stripe_checkout.get_or_create_stripe_customer", return_value="cus_test"), \
                patch.object(stripe.checkout.Session, "create", return_value=SimpleNamespace(url="https://example.com")) as create:
            for kind, bundle, price in (("coin", "coins100", "price_coin"), ("diamond", "diamonds10", "price_gem")):
                path = f"billing/{kind}-checkout-session"
                self.request("POST", path, 422, json={"bundle_id": "unknown"})
                self.request("POST", path, json={"bundle_id": bundle, "locale": "zh"})
                args = create.call_args.kwargs
                self.assertEqual(args["line_items"], [{"price": price, "quantity": 1}])
                self.assertEqual(args["metadata"]["user_id"], str(self.user.id))
                self.assertEqual(args["metadata"]["bundle_id"], bundle)
                self.assertEqual(args["payment_intent_data"]["metadata"], args["metadata"])
                self.assertTrue(args["success_url"].endswith("/zh/shop?checkout=success"))
                self.assertTrue(args["cancel_url"].endswith("/zh/shop?checkout=canceled"))
            self.assertEqual(create.call_count, 2)

    def test_missing_configuration_and_invalid_signature(self):
        with patch.dict(os.environ, {"STRIPE_SECRET_KEY": "", "STRIPE_WEBHOOK_SECRET": ""}):
            self.request("POST", "billing/coin-checkout-session", 503, json={"bundle_id": "coins100"})
            self.request("POST", "billing/webhook", 503, json={})
        self.request("POST", "billing/webhook", 400, json={})
        self.assertEqual(self.db.query(AssetTransaction).count(), 0)

    def event(self, kind="coin", bundle="coins100", payment="paid", event="completed", status=200):
        session = {"id": "cs_" + kind, "mode": "payment", "payment_status": payment,
                   "metadata": {"user_id": "1", "kind": kind + "_bundle", "bundle_id": bundle}}
        payload = {"id": f"evt_{kind}_{event}", "type": "checkout.session." + event, "data": {"object": session}}
        with patch.object(stripe.Webhook, "construct_event", return_value=payload):
            self.request("POST", "billing/webhook", status, json={})

    def test_unpaid_invalid_and_repeated_webhooks(self):
        self.event(payment="unpaid")
        self.event(bundle="missing")
        self.assertEqual(self.db.query(UserRewards).count(), 0)
        for kind, bundle in (("coin", "coins100"), ("diamond", "diamonds10")):
            self.event(kind, bundle)
            self.event(kind, bundle)
            self.event(kind, bundle, event="async_payment_succeeded")
        balance = self.db.query(UserRewards).one()
        self.assertEqual((balance.coins, balance.diamonds), (100, 10))
        for model in (AssetTransaction, StripeCheckoutFulfillment, UserNotification):
            self.assertEqual(self.db.query(model).count(), 2)

    def test_fulfillment_failure_is_atomic_and_retryable(self):
        with patch("services.stripe_checkout.create_user_notification", side_effect=RuntimeError("offline")), \
                self.assertLogs("services.stripe_events", level="ERROR"):
            self.event(status=500)
        for model in self.tables:
            self.assertEqual(self.db.query(model).count(), 0)
        self.event()
        self.assertEqual(self.db.query(UserRewards).one().coins, 100)

    def subscription(self, status="active", price="price_plus"):
        return stripe.Subscription.construct_from({
            "id": "sub_local", "customer": "cus_local", "status": status,
            "current_period_start": 1890000000, "current_period_end": 1900000000,
            "items": {"data": [{"id": "si_local", "price": {"id": price}}]},
        }, "sk_test_local")

    def sync(self, status, price="price_plus"):
        sub = self.subscription(status, price)
        subscriptions.sync_user_from_stripe_subscription(self.db, self.user, sub)
        self.db.refresh(self.user)

    @patch.object(stripe.Subscription, "retrieve")
    @patch.object(stripe.Subscription, "modify")
    def test_upgrade_preview_and_payment_pending_do_not_grant_access(self, modify, retrieve):
        self.sync("active")
        retrieve.return_value = self.subscription()
        body = {"plan": "premium", "billing_interval": "annual", "proration_date": 1891000000}
        invoice = {"amount_due": 1234, "currency": "usd", "lines": {"data": []}}
        with patch("services.subscription_changes._create_subscription_change_preview", return_value=invoice):
            preview = self.request("POST", "billing/change-preview", json=body)["data"]
        self.assertEqual((preview["action"], preview["amount_due"]), ("immediate", 1234))
        modify.assert_not_called()
        modify.return_value = SimpleNamespace(pending_update=True, latest_invoice=None)
        result = self.request("POST", "billing/change-subscription", json=body)
        self.assertEqual(result["data"]["action"], "payment_pending")
        self.assertEqual(modify.call_args.kwargs["payment_behavior"], "pending_if_incomplete")
        self.assertEqual(modify.call_args.kwargs["proration_date"], body["proration_date"])
        self.db.refresh(self.user)
        self.assertEqual(self.user.membership_plan, "plus")
        modify.return_value = self.subscription(price="price_premium")
        self.request("POST", "billing/change-subscription", json=body)
        self.db.refresh(self.user)
        self.assertEqual(self.user.membership_plan, "premium")

    @patch.object(stripe.Subscription, "retrieve")
    @patch.object(stripe.SubscriptionSchedule, "create")
    @patch.object(stripe.SubscriptionSchedule, "modify")
    def test_downgrade_keeps_current_access_until_next_period(self, modify, create, retrieve):
        self.sync("active", "price_premium")
        retrieve.return_value = self.subscription(price="price_premium")
        create.return_value = modify.return_value = SimpleNamespace(id="schedule_test")
        body = {"plan": "plus", "billing_interval": "monthly"}
        preview = self.request("POST", "billing/change-preview", json=body)["data"]
        self.assertEqual(preview["action"], "scheduled")
        create.assert_not_called()
        result = self.request("POST", "billing/change-subscription", json=body)["data"]
        self.assertEqual(result["action"], "scheduled")
        phases = modify.call_args.kwargs["phases"]
        self.assertEqual(phases[0]["end_date"], phases[1]["start_date"])
        self.assertEqual(phases[1]["items"][0]["price"], "price_plus")
        self.db.refresh(self.user)
        self.assertEqual(self.user.membership_plan, "premium")
        self.assertEqual(self.user.membership_pending_plan, "plus")
        self.assertEqual(self.user.membership_pending_effective_at, self.user.membership_expires_at)

    @patch.object(stripe.PaymentMethod, "retrieve")
    @patch.object(stripe.Customer, "modify")
    @patch.object(stripe.Subscription, "modify")
    def test_payment_method_must_belong_to_subscriber(self, modify, customer, retrieve):
        self.sync("active")
        body = {"payment_method_id": "pm_test"}
        retrieve.return_value = {"customer": "cus_other"}
        result = self.request("POST", "billing/payment-method", 400, json=body)
        self.assertEqual(result["detail"], "payment_method_customer_mismatch")
        customer.assert_not_called()
        modify.assert_not_called()
        retrieve.return_value = {"customer": {"id": "cus_local"}}
        modify.return_value = self.subscription()
        self.request("POST", "billing/payment-method", json=body)
        self.assertEqual(customer.call_args.args[0], "cus_local")
        self.assertEqual(modify.call_args.kwargs["default_payment_method"], "pm_test")

    @patch.object(stripe.Subscription, "retrieve")
    @patch.object(stripe.SetupIntent, "create")
    @patch.object(stripe.billing_portal.Session, "create")
    def test_payment_setup_and_billing_portal(self, portal, setup, retrieve):
        self.request("POST", "billing/payment-method-setup", 400)
        self.sync("active")
        retrieve.return_value = self.subscription()
        setup.return_value = SimpleNamespace(client_secret="setup_test")
        portal.return_value = SimpleNamespace(url="https://example.com/manage")
        data = self.request("POST", "billing/payment-method-setup")["data"]
        self.assertEqual(data["client_secret"], "setup_test")
        self.assertEqual(setup.call_args.kwargs["customer"], "cus_local")
        self.request("POST", "billing/portal-session", json={"locale": "zh"})
        self.assertTrue(portal.call_args.kwargs["return_url"].endswith("/zh/membership?portal=return"))

    def test_trial_upgrade_and_pending_downgrade(self):
        self.sync("trialing")
        self.assertTrue(self.user.membership_trial_used)
        self.assertEqual(self.user.membership_plan, "plus")
        self.sync("active", "price_premium")
        self.assertEqual(self.user.membership_plan, "premium")
        self.assertEqual(self.user.membership_billing_interval, "annual")
        self.assertEqual(self.user.membership_expires_at, datetime.utcfromtimestamp(1900000000))
        self.user.membership_pending_plan = "plus"
        self.user.membership_pending_billing_interval = "monthly"
        self.sync("active")
        self.assertIsNone(self.user.membership_pending_plan)
        self.assertEqual(self.user.membership_plan, "plus")

    def test_terminal_status_removes_access_and_pending_changes(self):
        for status in ("unpaid", "canceled", "incomplete_expired"):
            self.sync("active")
            self.user.membership_pending_plan = "premium"
            self.sync(status)
            self.assertEqual(self.user.membership_plan, "free")
            self.assertTrue(self.user.membership_trial_used)
            for key in ("membership_expires_at", "membership_pending_plan", "stripe_subscription_id"):
                self.assertIsNone(getattr(self.user, key))

    @patch.object(stripe.Subscription, "retrieve")
    @patch.object(stripe.SubscriptionSchedule, "retrieve")
    @patch.object(stripe.SubscriptionSchedule, "release")
    def test_billing_status_and_cancel_scheduled_change(self, release, schedule, retrieve):
        self.sync("active", "price_premium")
        sub = self.subscription(price="price_premium")
        sub.schedule = "sched_change"
        retrieve.return_value = sub
        schedule.return_value = {"status": "active", "phases": [
            {"start_date": 1890000000, "items": [{"price": "price_premium"}]},
            {"start_date": 1900000000, "items": [{"price": {"id": "price_plus"}}]},
        ]}
        state = self.request("GET", "billing/status")["data"]
        self.assertEqual(state["pending_plan"], "plus")
        self.assertEqual(state["pending_billing_interval"], "monthly")
        self.request("POST", "billing/cancel-scheduled-change")
        release.assert_called_once_with("sched_change")
        self.db.refresh(self.user)
        self.assertEqual(self.user.membership_plan, "premium")
        self.assertIsNone(self.user.membership_pending_plan)
        self.assertIsNone(self.user.stripe_subscription_schedule_id)

    @patch.object(stripe.Subscription, "retrieve")
    def test_subscription_checkout_attaches_trial_and_notifies_once(self, retrieve):
        retrieve.return_value = self.subscription("trialing")
        session = {"mode": "subscription", "subscription": "sub_local", "customer": "cus_local",
                   "metadata": {"user_id": "1", "plan": "plus", "billing_interval": "monthly"}}
        event = {"type": "checkout.session.completed", "id": "evt_trial", "data": {"object": session}}
        with patch.object(stripe.Webhook, "construct_event", return_value=event):
            for _ in range(2):
                self.request("POST", "billing/webhook", json={})
        self.db.refresh(self.user)
        self.assertTrue(self.user.membership_trial_used)
        self.assertEqual(self.user.stripe_subscription_id, "sub_local")
        self.assertEqual(self.db.query(UserNotification).one().title, "Free Trial Started")
        self.assertEqual(self.db.query(AssetTransaction).count(), 0)

    def test_unknown_price_or_incomplete_payment_does_not_activate(self):
        self.sync("incomplete")
        self.sync("active", "price_missing")
        self.assertEqual(self.user.membership_plan, "free")

    def test_change_timing(self):
        for current, target, timing in (
            (("plus", "monthly"), ("premium", "monthly"), "immediate"),
            (("plus", "monthly"), ("plus", "annual"), "immediate"),
            (("premium", "annual"), ("premium", "monthly"), "scheduled"),
            (("premium", "monthly"), ("plus", "annual"), "scheduled"),
            (("plus", "monthly"), ("plus", "monthly"), "no_change"),
        ):
            self.assertEqual(subscriptions._change_timing(*current, *target), timing)

    def test_current_subscription_is_not_cleared_by_late_cancellation(self):
        self.sync("active", "price_premium")
        for sub_id, expected in (("sub_previous", "premium"), ("sub_local", "free")):
            payload = {"id": "evt_" + sub_id, "type": "customer.subscription.deleted",
                       "data": {"object": {"id": sub_id, "customer": "cus_local"}}}
            with patch.object(stripe.Webhook, "construct_event", return_value=payload):
                self.request("POST", "billing/webhook", json={})
            self.db.refresh(self.user)
            self.assertEqual(self.user.membership_plan, expected)
        self.assertEqual(self.db.query(UserNotification).count(), 1)

    def test_stale_or_incomplete_checkout_cannot_replace_active_subscription(self):
        self.sync("active", "price_premium")
        session = {"mode": "subscription", "subscription": "sub_old", "customer": "cus_old",
                   "metadata": {"user_id": "1"}}
        event = {"type": "checkout.session.completed", "id": "evt_old", "data": {"object": session}}
        for status in ("canceled", "incomplete", "unpaid", "incomplete_expired"):
            old = SimpleNamespace(id="sub_old", status=status)
            with patch.object(stripe.Webhook, "construct_event", return_value=event), \
                    patch.object(stripe.Subscription, "retrieve", return_value=old):
                self.request("POST", "billing/webhook", json={})
            self.db.refresh(self.user)
            self.assertEqual(self.user.stripe_customer_id, "cus_local")
            self.assertEqual(self.user.stripe_subscription_id, "sub_local")
            self.assertEqual(self.user.membership_plan, "premium")
        self.assertEqual(self.db.query(UserNotification).count(), 0)

    def test_previous_subscription_update_and_schedule_leave_new_plan_intact(self):
        self.sync("active", "price_premium")
        self.user.membership_pending_plan = "plus"
        self.user.stripe_subscription_schedule_id = "sched_new"
        self.db.commit()
        old = SimpleNamespace(id="sub_previous", status="canceled", metadata={}, customer="cus_local")
        for kind, obj in (
            ("customer.subscription.updated", {"id": old.id}),
            ("subscription_schedule.canceled", {"id": "sched_old", "subscription": old.id, "status": "canceled"}),
        ):
            payload = {"id": "evt_old", "type": kind, "data": {"object": obj}}
            with patch.object(stripe.Webhook, "construct_event", return_value=payload), \
                    patch.object(stripe.Subscription, "retrieve", return_value=old):
                self.request("POST", "billing/webhook", json={})
            self.db.refresh(self.user)
            self.assertEqual(self.user.membership_plan, "premium")
            self.assertEqual(self.user.membership_pending_plan, "plus")
            self.assertEqual(self.user.stripe_subscription_schedule_id, "sched_new")

    @patch.object(stripe.checkout.Session, "create", return_value=SimpleNamespace(url="https://example.com"))
    @patch.object(stripe.Subscription, "list")
    @patch.object(subscriptions, "get_membership_trial_days", return_value=7)
    def test_subscription_checkout_trial_and_existing_subscriber(self, days, history, create):
        self.user.stripe_customer_id = "cus_local"
        self.db.commit()
        path = "billing/checkout-session"
        body = {"plan": "plus", "billing_interval": "monthly", "locale": "en"}
        for past in ([], ["old"]):
            history.return_value = SimpleNamespace(data=past)
            self.request("POST", path, json=body)
            args = create.call_args.kwargs
            self.assertEqual(args["mode"], "subscription")
            self.assertEqual(args["customer"], "cus_local")
            self.assertEqual(args["subscription_data"].get("trial_period_days"), None if past else 7)
        self.sync("active")
        with patch.object(stripe.Subscription, "retrieve", return_value=SimpleNamespace(status="active")):
            error = self.request("POST", path, 400, json=body)
            self.assertEqual(error["detail"], "already_has_active_subscription")
        self.assertEqual(create.call_count, 2)
