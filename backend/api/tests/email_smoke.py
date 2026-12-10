"""Send a real message through the configured SMTP service."""

import os
import unittest

from utils.email_service import EmailService


class EmailSmokeTest(unittest.IsolatedAsyncioTestCase):
    async def test_smtp_accepts_message(self):
        required_settings = ("SMTP_USER", "SMTP_PASSWORD", "EMAIL_SMOKE_TEST_RECIPIENT")
        missing_settings = [name for name in required_settings if not os.getenv(name, "").strip()]
        self.assertFalse(missing_settings, f"Missing email settings: {', '.join(missing_settings)}")

        recipient = os.environ["EMAIL_SMOKE_TEST_RECIPIENT"].strip()
        sent = await EmailService().send_email(
            recipient,
            "DeepBrain Tech SMTP smoke test",
            "<p>This automated message checks the DeepBrain Tech email service.</p>",
        )

        self.assertTrue(sent, "The SMTP service did not accept the smoke test email.")
