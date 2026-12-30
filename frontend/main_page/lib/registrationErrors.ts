export type FormField =
  | "username"
  | "country"
  | "email"
  | "verificationCode"
  | "password"
  | "confirmPassword"
  | "dateOfBirth"
  | "agreeTerms";

const mapApiField = (value: string): FormField | undefined => {
  if (value === "username") return "username";
  if (value === "email") return "email";
  if (value === "verification_code") return "verificationCode";
  if (value === "password") return "password";
  if (value === "date_of_birth") return "dateOfBirth";
  if (value === "country") return "country";
  return undefined;
};

export function createRegistrationErrorParser(t: (key: string) => string) {
  const friendlyValidationMessage = (
    locField: FormField | undefined,
    rawMsg: string,
    fallback: string
  ): { message: string; field?: FormField } => {
    const low = rawMsg.toLowerCase();
    const looksLikeEmail =
      locField === "email" ||
      (low.includes("email") && (low.includes("valid") || low.includes("@")));
    if (looksLikeEmail) {
      return { message: t("register.emailInvalid"), field: locField ?? "email" };
    }
    if (locField === "username" || low.includes("username")) {
      return { message: t("auth.AUTH_USERNAME_INVALID"), field: locField ?? "username" };
    }
    if (locField === "password" || (low.includes("password") && low.includes("least"))) {
      return { message: t("register.passwordTooShort"), field: locField ?? "password" };
    }
    if (locField === "verificationCode") {
      return { message: t("register.verificationCodeInvalid"), field: "verificationCode" };
    }
    if (locField === "dateOfBirth" || low.includes("date")) {
      return { message: t("register.dateInvalid"), field: locField ?? "dateOfBirth" };
    }
    return { message: fallback, field: locField };
  };

  const parseApiError = (detail: unknown, fallback: string): { message: string; field?: FormField } => {
    if (typeof detail === "string") {
      const codeFieldMap: Partial<Record<string, FormField>> = {
        AUTH_USERNAME_EXISTS: "username",
        AUTH_USERNAME_INVALID: "username",
        AUTH_EMAIL_EXISTS: "email",
        EMAIL_NOT_FOUND: "email",
        VERIFICATION_CODE_INVALID: "verificationCode",
      };
      if (/^[A-Z_]+$/.test(detail)) {
        return { message: t(`auth.${detail}`), field: codeFieldMap[detail] };
      }
      return friendlyValidationMessage(undefined, detail, fallback);
    }

    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0];
      if (typeof first === "string") {
        return friendlyValidationMessage(undefined, first, fallback);
      }
      if (first && typeof first === "object") {
        const item = first as { msg?: unknown; loc?: unknown };
        const rawMsg = typeof item.msg === "string" && item.msg.trim() ? item.msg : "";
        const locField =
          Array.isArray(item.loc) && typeof item.loc[item.loc.length - 1] === "string"
            ? mapApiField(item.loc[item.loc.length - 1] as string)
            : undefined;
        if (!rawMsg) {
          return { message: fallback, field: locField };
        }
        return friendlyValidationMessage(locField, rawMsg, fallback);
      }
    }

    if (detail && typeof detail === "object" && "message" in detail) {
      const message = (detail as { message?: unknown }).message;
      if (typeof message === "string" && message.trim()) {
        return friendlyValidationMessage(undefined, message, fallback);
      }
    }

    return { message: fallback };
  };
  return parseApiError;
}
