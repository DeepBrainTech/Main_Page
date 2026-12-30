import assert from "node:assert/strict";
import test from "node:test";
import { createRegistrationErrorParser } from "../lib/registrationErrors.ts";

const parse = createRegistrationErrorParser((key) => key);

test("duplicate accounts and invalid verification codes target the right input", () => {
  for (const [code, field] of [
    ["AUTH_USERNAME_EXISTS", "username"],
    ["AUTH_EMAIL_EXISTS", "email"],
    ["VERIFICATION_CODE_INVALID", "verificationCode"],
  ]) {
    assert.deepEqual(parse(code, "fallback"), { message: "auth." + code, field });
  }
});

test("nested FastAPI validation errors retain the field and localized message", () => {
  assert.deepEqual(parse([{ loc: ["body", "date_of_birth"], msg: "Invalid date" }], "fallback"),
    { field: "dateOfBirth", message: "register.dateInvalid" });
  assert.equal(parse([{ loc: ["body", "password"], msg: "too short" }], "fallback").message,
    "register.passwordTooShort");
});

test("malformed responses use the general fallback", () => {
  for (const detail of [null, [], {}, 42]) {
    assert.deepEqual(parse(detail, "fallback"), { message: "fallback" });
  }
});
