import { apiFetch } from "@/lib/api-config";

export async function checkRegistrationAvailability(field: "username" | "email", value: string) {
  const response = await apiFetch(`/api/auth/check-availability?${field}=${encodeURIComponent(value)}`);
  if (!response.ok) return undefined;
  const result = await response.json();
  return result?.data?.[`${field}_available`] as boolean | undefined;
}

export function sendRegistrationCode(email: string, locale: string) {
  return apiFetch("/api/auth/send-verification-code", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, language: locale === "zh" ? "zh" : "en" }),
  });
}

export function registerAccount(data: {
  username: string;
  email: string;
  password: string;
  verification_code: string;
  date_of_birth: string | null;
  country: string | null;
}) {
  return apiFetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}
