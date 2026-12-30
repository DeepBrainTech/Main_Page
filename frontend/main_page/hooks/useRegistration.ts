import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/i18n-navigation";
import { useTranslations } from "next-intl";
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from "@/constants/username";
import { useAuthNavigation } from "@/hooks/useAuthNavigation";
import { createRegistrationErrorParser, type FormField } from "@/lib/registrationErrors";
import { checkRegistrationAvailability, registerAccount, sendRegistrationCode } from "@/services/registrationApi";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function useAvailability(
  field: "username" | "email",
  value: string,
  message: string,
  setErrors: React.Dispatch<React.SetStateAction<Partial<Record<FormField, string>>>>,
) {
  useEffect(() => {
    if (!value) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const available = await checkRegistrationAvailability(field, value);
        if (!active || available === undefined) return;
        setErrors((previous) => {
          if (!available) return { ...previous, [field]: message };
          if (previous[field] !== message) return previous;
          const next = { ...previous };
          delete next[field];
          return next;
        });
      } catch {
        // Registration performs the authoritative check.
      }
    }, 400);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [field, value, message, setErrors]);
}

export function useRegistration() {
  const router = useRouter();
  const { destination, authHref } = useAuthNavigation();
  const params = useParams();
  const locale = params.locale as string;
  const t = useTranslations();

  const [formData, setFormData] = useState({
    username: "",
    country: "",
    email: "",
    verificationCode: "",
    password: "",
    confirmPassword: "",
    dateOfBirth: "",
  });
  const [generalError, setGeneralError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FormField, string>>>({});
  const [successMessage, setSuccessMessage] = useState("");
  const usernameRef = useRef<HTMLInputElement>(null);
  const countryRef = useRef<HTMLButtonElement>(null);
  const dateOfBirthRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const verificationCodeRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);
  const agreeTermsRef = useRef<HTMLInputElement>(null);

  const focusField = (field: FormField) => {
    let target: HTMLInputElement | HTMLButtonElement | null = null;
    if (field === "username") target = usernameRef.current;
    if (field === "country") target = countryRef.current;
    if (field === "dateOfBirth") target = dateOfBirthRef.current;
    if (field === "email") target = emailRef.current;
    if (field === "verificationCode") target = verificationCodeRef.current;
    if (field === "password") target = passwordRef.current;
    if (field === "confirmPassword") target = confirmPasswordRef.current;
    if (field === "agreeTerms") target = agreeTermsRef.current;

    if (!target) return;
    target.focus();
    target.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const raiseFieldError = (field: FormField, message: string) => {
    setFieldErrors((prev) => ({ ...prev, [field]: message }));
    setGeneralError("");
    focusField(field);
  };

  const clearFieldError = (field: FormField) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const parseApiError = createRegistrationErrorParser(t);
  const reportError = (detail: unknown) => {
    const parsed = parseApiError(detail, t("register.registerFailed"));
    if (parsed.field) raiseFieldError(parsed.field, parsed.message);
    else setGeneralError(parsed.message);
  };

  const username = formData.username.trim();
  const email = formData.email.trim();
  useAvailability("username", username.length >= USERNAME_MIN_LENGTH && username.length <= USERNAME_MAX_LENGTH ? username : "", t("auth.AUTH_USERNAME_EXISTS"), setFieldErrors);
  useAvailability("email", emailPattern.test(email) ? email : "", t("auth.AUTH_EMAIL_EXISTS"), setFieldErrors);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const field = e.target.name as FormField;
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
    clearFieldError(field);
    setGeneralError("");
  };

  const handleSendCode = async () => {
    setGeneralError("");
    setSuccessMessage("");

    const email = formData.email.trim();
    setFormData((prev) => ({ ...prev, email }));

    if (!email) {
      raiseFieldError("email", t("register.emailRequired"));
      return;
    }

    if (!emailPattern.test(email)) {
      raiseFieldError("email", t("register.emailInvalid"));
      return;
    }

    clearFieldError("email");
    setSendingCode(true);

    try {
      const response = await sendRegistrationCode(email, locale);
      if (!response.ok) {
        reportError((await response.json())?.detail);
        return;
      }

      setSuccessMessage(t("register.verificationCodeSent"));
      setCountdown(60);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : t("register.registerFailed");
      setGeneralError(errorMessage);
    } finally {
      setSendingCode(false);
    }
  };

  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => {
        setCountdown(countdown - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError("");
    setFieldErrors({});

    const username = formData.username.trim();
    const country = formData.country.trim();
    const email = formData.email.trim();
    const verificationCode = formData.verificationCode.trim();
    setFormData((prev) => ({ ...prev, username, country, email, verificationCode }));

    if (username.length < USERNAME_MIN_LENGTH || username.length > USERNAME_MAX_LENGTH) {
      raiseFieldError("username", t("auth.AUTH_USERNAME_INVALID"));
      return;
    }

    if (!formData.dateOfBirth) {
      raiseFieldError("dateOfBirth", t("register.dateOfBirthRequired"));
      return;
    }

    if (!country) {
      raiseFieldError("country", t("register.countryRequired"));
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      raiseFieldError("confirmPassword", t("register.passwordMismatch"));
      return;
    }

    if (formData.password.length < 6) {
      raiseFieldError("password", t("register.passwordTooShort"));
      return;
    }

    if (!agreedToTerms) {
      raiseFieldError("agreeTerms", t("register.agreeTermsRequired"));
      return;
    }

    setLoading(true);

    try {
      const response = await registerAccount({
        username,
        email,
        password: formData.password,
        verification_code: verificationCode,
        date_of_birth: formData.dateOfBirth || null,
        country: country || null,
      });
      if (!response.ok) {
        reportError((await response.json())?.detail);
        return;
      }

      // Cookie was set by the response; branch on the auto_login signal.
      const result = await response.json().catch(() => null);

      if (result?.data?.auto_login) {
        router.replace(destination);
      } else {
        router.replace(authHref("/login?registered=true"));
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : t("register.registerFailed");
      setGeneralError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return {
    router, destination, authHref, locale, t, formData, setFormData, generalError,
    setGeneralError, loading, sendingCode, countdown, agreedToTerms, setAgreedToTerms, fieldErrors,
    setFieldErrors, successMessage, usernameRef, countryRef, dateOfBirthRef, emailRef,
    verificationCodeRef, passwordRef, confirmPasswordRef, agreeTermsRef, clearFieldError,
    handleChange, handleSendCode, handleSubmit,
  };
}
