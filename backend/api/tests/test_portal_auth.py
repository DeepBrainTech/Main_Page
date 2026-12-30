from datetime import timedelta
from unittest.mock import patch

from portal_case import PortalCase, User, verification_service
from auth import ACCESS_TOKEN_COOKIE_NAME, create_access_token


class AuthenticationTests(PortalCase):
    registration = dict(username="tester1", email="user1@example.com", password="test-pass",
                        verification_code="123456", country="us")

    def register(self, status=201, **changes):
        body = {**self.registration, **changes}
        self.assertTrue(verification_service.save_code(body["email"], "123456"))
        return self.request("POST", "auth/register", status, json=body)

    def test_registration_cookie_profile_and_logout(self):
        result = self.register()
        profile = self.request("GET", "auth/me")
        self.assertEqual(profile["id"], result["data"]["user_id"])
        self.assertEqual(profile["country"], "US")
        self.assertNotIn("hashed_password", profile)
        self.assertNotEqual(self.db.query(User).one().hashed_password, "test-pass")
        self.request("POST", "auth/logout")
        self.request("GET", "auth/me", 401)

    def test_duplicate_identity(self):
        self.sign_in()
        self.assertEqual(self.register(400, email="another@example.com")["detail"], "AUTH_USERNAME_EXISTS")
        self.assertEqual(self.register(400, username="another")["detail"], "AUTH_EMAIL_EXISTS")
        self.assertEqual(self.db.query(User).count(), 1)

    def test_registration_availability_checks_both_fields(self):
        self.sign_in()
        path = "auth/check-availability"
        self.request("GET", path, 400)
        self.request("GET", path + "?username=%20", 400)
        data = self.request("GET", path + "?username=tester1&email=new@example.com")["data"]
        self.assertEqual(data, {"username_available": False, "email_available": True})

    @patch("services.account.verify_google_token")
    def test_google_account_creation_handles_name_collision_and_repeat_login(self, verify):
        self.sign_in()
        self.client.cookies.clear()
        verify.return_value = {"name": "tester1", "email": "other@example.com", "sub": "new-google"}
        body = {"id_token": "local-token"}
        for _ in range(2):
            self.request("POST", "auth/google", json=body)
            me = self.request("GET", "auth/me")
            self.assertNotEqual(me["username"], "tester1")
            self.assertEqual(me["email"], "other@example.com")
            self.request("POST", "auth/logout")
        verify.return_value = {**verify.return_value, "sub": "another-google"}
        self.request("POST", "auth/google", 400, json=body)
        self.assertEqual(self.db.query(User).count(), 2)

    @patch("services.email_verification.email_service.send_verification_code", return_value=True)
    def test_verification_delivery_and_storage_failure(self, send):
        body = {"email": self.registration["email"], "language": "en"}
        self.request("POST", "auth/send-reset-password-code", 404, json=body)
        send.assert_not_called()
        self.request("POST", "auth/send-verification-code", json=body)
        code = send.await_args.args[1]
        self.assertEqual(send.await_args.kwargs["language"], "en")
        self.request("POST", "auth/register", 201, json={**self.registration, "verification_code": code})
        send.return_value = False
        result = self.request("POST", "auth/send-reset-password-code", 500, json=body)
        self.assertEqual(result["detail"], "EMAIL_SEND_FAILED")
        with patch.object(verification_service, "save_code", return_value=False):
            result = self.request("POST", "auth/send-verification-code", 500, json=body)
            self.assertEqual(result["detail"], "VERIFICATION_CODE_SAVE_FAILED")
        self.assertEqual(send.await_count, 2)

    def test_rename_renews_session_and_rejects_duplicate(self):
        self.sign_in(2)
        self.register()
        self.request("PATCH", "auth/me", 400, json={"username": "tester2"})
        self.request("PATCH", "auth/me", json={"username": "renamed", "country": "ca"})
        me = self.request("GET", "auth/me")
        self.assertEqual((me["username"], me["country"]), ("renamed", "CA"))
        self.assertEqual(self.db.get(User, 2).username, "tester2")

    def test_invalid_avatar_files(self):
        for content, mime, error in ((b"", "image/png", "AUTH_AVATAR_EMPTY"),
                                     (b"text", "text/plain", "AUTH_AVATAR_UNSUPPORTED")):
            self.sign_in()
            result = self.request("POST", "auth/avatar", 400, files={"file": ("avatar", content, mime)})
            self.assertEqual(result["detail"], error)

    def test_invalid_expired_and_consumed_codes(self):
        self.register(400, verification_code="000000")
        verification_service.save_code(self.registration["email"], "123456", expire_minutes=-1)
        self.request("POST", "auth/register", 400, json=self.registration)
        self.assertEqual(self.db.query(User).count(), 0)
        self.register()
        error = self.request("POST", "auth/register", 400, json=self.registration)
        self.assertEqual(error["detail"], "VERIFICATION_CODE_INVALID")

    def test_password_reset_changes_credentials_once(self):
        self.register()
        self.request("POST", "auth/logout")
        body = dict(email=self.registration["email"], verification_code="654321", new_password="new-pass")
        self.request("POST", "auth/reset-password", 400, json=body)
        verification_service.save_code(body["email"], "654321")
        self.request("POST", "auth/reset-password", json=body)
        self.request("POST", "auth/reset-password", 400, json=body)
        self.request("POST", "auth/login", 401, data=dict(username="tester1", password="test-pass"))
        self.request("GET", "auth/me", 401)
        self.request("POST", "auth/login", data=dict(username=body["email"], password="new-pass"))
        self.assertEqual(self.request("GET", "auth/me")["username"], "tester1")

    def test_session_and_persistent_logins(self):
        self.register()
        for remember in (False, True):
            self.request("POST", "auth/logout")
            response = self.client.post("/api/auth/login", data={
                "username": "tester1", "password": "test-pass", "remember_me": remember})
            self.assertEqual(response.status_code, 200)
            header = response.headers["set-cookie"].lower()
            self.assertIn("httponly", header)
            self.assertEqual("max-age=" in header, remember)
            self.request("GET", "auth/verify")

    def test_expired_cookie(self):
        user = self.sign_in()
        token = create_access_token({"sub": user.username}, timedelta(minutes=-1))
        self.client.cookies.set(ACCESS_TOKEN_COOKIE_NAME, token)
        self.request("GET", "auth/verify", 401)

    def test_anonymous_access(self):
        for url in ("auth/me", "user/assessments", "user/quest/progress", "notifications",
                    "billing/status", "user/assets", "user/shop/inventory", "user/rewards"):
            with self.subTest(url=url):
                self.request("GET", url, 401)
        for url, body in (("user/check-in", {}), ("user/quest/levels/1/complete", {"stars": 3}),
                          ("monkey-chat", {"message": "Hello"})):
            with self.subTest(url=url):
                self.request("POST", url, 401, json=body)

    @patch("services.account.verify_google_token")
    def test_google_login_links_existing_email_and_rejects_disabled_user(self, verify):
        user = self.sign_in()
        self.client.cookies.clear()
        body = {"id_token": "test-id"}
        verify.return_value = None
        self.request("POST", "auth/google", 401, json=body)
        verify.return_value = {"email": user.email, "sub": "google-test"}
        self.request("POST", "auth/google", json=body)
        self.db.refresh(user)
        self.assertEqual(user.google_id, "google-test")
        self.assertEqual(self.db.query(User).count(), 1)
        user.is_active = False
        self.db.commit()
        self.request("POST", "auth/google", 403, json=body)
