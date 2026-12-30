import { getApiUrl } from "@/services/apiClient";

function postPasswordRecovery(endpoint: string, body: Record<string, string>) {
  // Password recovery does not require a cross-origin session cookie.
  return fetch(getApiUrl(endpoint), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function requestResetCode(email: string, locale: string) {
  return postPasswordRecovery("/api/auth/send-reset-password-code", {
    email, language: locale === "zh" ? "zh" : "en",
  });
}

export function resetPassword(email: string, code: string, password: string) {
  return postPasswordRecovery("/api/auth/reset-password", {
    email, verification_code: code, new_password: password,
  });
}
