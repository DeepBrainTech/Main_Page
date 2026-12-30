"use client";

import { useState } from "react";
import Image from "next/image";
import { Link } from "@/lib/i18n-navigation";
import CountrySelect from "@/components/ui/CountrySelect";
import GoogleLoginButton from "@/components/auth/GoogleLoginButton";
import AuthPageShell from "@/components/auth/AuthPageShell";
import AuthTextField from "@/components/auth/AuthTextField";
import CompleteProfileDialog from "@/components/features/profile/CompleteProfileDialog";
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from "@/constants/username";
import { useRegistration } from "@/hooks/useRegistration";
import type { FormField } from "@/lib/registrationErrors";

export default function RegistrationForm() {
  const {
    router, destination, authHref, locale, t, formData, setFormData, generalError,
    setGeneralError, loading, sendingCode, countdown, agreedToTerms, setAgreedToTerms, fieldErrors,
    setFieldErrors, successMessage, usernameRef, countryRef, dateOfBirthRef, emailRef,
    verificationCodeRef, passwordRef, confirmPasswordRef, agreeTermsRef, clearFieldError,
    handleChange, handleSendCode, handleSubmit,
  } = useRegistration();
  const [showCompleteProfile, setShowCompleteProfile] = useState(false);
  const [completeProfileUsername, setCompleteProfileUsername] = useState("");
  const isGoogleLoginEnabled = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);
  const controlClassName = (field: FormField, hasLeadingIcon = false) =>
    `h-12 w-full rounded-[5px] border bg-white py-3 text-base leading-6 text-[#080808] outline-none transition placeholder:text-[#818181] ${
      hasLeadingIcon ? "pl-[3.25rem] pr-4" : "px-4"
    } ${
      fieldErrors[field]
        ? "border-rose-400 ring-2 ring-rose-100"
        : "border-[#9e9e9e] focus:border-[#3692f6] focus:ring-2 focus:ring-[#3692f6]/15"
    }`;

  return (
    <AuthPageShell contentClassName="items-start py-10 lg:py-16">
      <div className="w-full">
        <header className="mb-7 text-center">
          <h1 className="text-2xl font-semibold leading-8 tracking-[-0.018em] text-[#080808]">
            {t("register.heading")}
          </h1>
          <p className="mt-2 text-base leading-6 text-[#636363]">{t("register.subtitle")}</p>
        </header>

        <form onSubmit={handleSubmit} className="space-y-4">
          {successMessage && (
            <div className="rounded-[7px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700" role="status">
              {successMessage}
            </div>
          )}

          <AuthTextField
            inputRef={usernameRef}
            id="username"
            name="username"
            label={t("register.username")}
            icon="email"
            value={formData.username}
            onChange={handleChange}
            error={fieldErrors.username}
            required
            minLength={USERNAME_MIN_LENGTH}
            maxLength={USERNAME_MAX_LENGTH}
            autoComplete="username"
            placeholder={t("register.usernamePlaceholder")}
          />

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <AuthTextField
              inputRef={dateOfBirthRef}
              id="dateOfBirth"
              name="dateOfBirth"
              label={t("register.dateOfBirth")}
              type="date"
              value={formData.dateOfBirth}
              onChange={handleChange}
              error={fieldErrors.dateOfBirth}
              required
            />

            <div className="min-w-0 space-y-1.5">
              <label htmlFor="country" className="block text-sm font-medium leading-none text-[#123a64]">
                {t("register.country")}
              </label>
              <CountrySelect
                id="country"
                value={formData.country}
                onChange={(code) => {
                  setFormData({ ...formData, country: code });
                  clearFieldError("country");
                  setGeneralError("");
                }}
                locale={locale}
                placeholder={t("register.countryPlaceholder")}
                className={`${controlClassName("country")} flex items-center text-left`}
                buttonRef={countryRef}
                invalid={Boolean(fieldErrors.country)}
                describedBy={fieldErrors.country ? "country-error" : undefined}
              />
              {fieldErrors.country && (
                <p id="country-error" className="text-xs leading-4 text-rose-600" role="alert">
                  {fieldErrors.country}
                </p>
              )}
            </div>
          </div>

          <AuthTextField
            inputRef={emailRef}
            id="email"
            name="email"
            label={t("register.email")}
            icon="email"
            type="email"
            value={formData.email}
            onChange={handleChange}
            error={fieldErrors.email}
            required
            autoComplete="email"
            placeholder={t("register.emailPlaceholder")}
          />

          <div className="space-y-1.5">
            <label htmlFor="verificationCode" className="block text-sm font-medium leading-none text-[#123a64]">
              {t("register.verificationCode")}
            </label>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Image
                  src="/auth/email.svg"
                  alt=""
                  width={24}
                  height={24}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-1/2 h-6 w-6 -translate-y-1/2"
                />
                <input
                  ref={verificationCodeRef}
                  id="verificationCode"
                  name="verificationCode"
                  type="text"
                  value={formData.verificationCode}
                  onChange={handleChange}
                  required
                  maxLength={6}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  aria-invalid={Boolean(fieldErrors.verificationCode)}
                  aria-describedby={fieldErrors.verificationCode ? "verificationCode-error" : undefined}
                  placeholder={t("register.verificationCodePlaceholder")}
                  className={controlClassName("verificationCode", true)}
                />
              </div>
              <button
                type="button"
                onClick={handleSendCode}
                disabled={sendingCode || countdown > 0}
                className="h-12 shrink-0 rounded-[7px] border border-[#dfdfdf] bg-white px-4 text-sm font-medium text-[#3692f6] transition hover:bg-sky-50 focus:outline-none focus:ring-2 focus:ring-[#3692f6]/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {sendingCode
                  ? t("register.sendingCode")
                  : countdown > 0
                  ? t("register.resendCode", { seconds: countdown })
                  : t("register.sendCode")}
              </button>
            </div>
            {fieldErrors.verificationCode && (
              <p id="verificationCode-error" className="text-xs leading-4 text-rose-600" role="alert">
                {fieldErrors.verificationCode}
              </p>
            )}
          </div>

          <AuthTextField
            inputRef={passwordRef}
            id="password"
            name="password"
            label={t("register.password")}
            icon="password"
            type="password"
            value={formData.password}
            onChange={handleChange}
            error={fieldErrors.password}
            required
            minLength={6}
            autoComplete="new-password"
            placeholder={t("register.passwordPlaceholder")}
          />

          <AuthTextField
            inputRef={confirmPasswordRef}
            id="confirmPassword"
            name="confirmPassword"
            label={t("register.confirmPassword")}
            icon="password"
            type="password"
            value={formData.confirmPassword}
            onChange={handleChange}
            error={fieldErrors.confirmPassword}
            required
            minLength={6}
            autoComplete="new-password"
            placeholder={t("register.confirmPasswordPlaceholder")}
          />

          <div className={`flex items-start gap-2 pt-1 text-xs leading-5 ${fieldErrors.agreeTerms ? "text-rose-600" : "text-[#636363]"}`}>
            <input
              ref={agreeTermsRef}
              id="agreeTerms"
              type="checkbox"
              checked={agreedToTerms}
              onChange={(event) => {
                setAgreedToTerms(event.target.checked);
                clearFieldError("agreeTerms");
                setGeneralError("");
              }}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#9e9e9e] text-[#3692f6] focus:ring-[#3692f6]"
            />
            <label htmlFor="agreeTerms">
              <span>{t("register.termsAgreementPrefix")} </span>
              <Link
                href="/terms-of-service"
                className="font-medium text-[#3692f6] underline-offset-2 hover:underline"
              >
                {t("register.termsOfService")}
              </Link>
              <span> {t("register.termsAgreementAnd")} </span>
              <Link
                href="/privacy-policy"
                className="font-medium text-[#3692f6] underline-offset-2 hover:underline"
              >
                {t("register.privacyPolicy")}
              </Link>
              <span>{t("register.termsAgreementSuffix")}</span>
            </label>
          </div>
          {fieldErrors.agreeTerms && (
            <p className="text-xs leading-4 text-rose-600" role="alert">
              {fieldErrors.agreeTerms}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="h-12 w-full rounded-[7px] bg-[#3692f6] px-8 text-[1.0625rem] font-medium text-white transition hover:bg-[#197fe5] focus:outline-none focus:ring-2 focus:ring-[#3692f6]/30 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? t("register.buttonLoading") : t("register.button")}
          </button>

          {generalError && (
            <p className="text-center text-sm text-rose-600" role="alert">
              {generalError}
            </p>
          )}
        </form>

        {isGoogleLoginEnabled && (
          <div className="mt-3">
            <GoogleLoginButton
              variant="signup"
              width={480}
              onSuccess={(opts) => {
                if (opts.needsProfileCompletion) {
                  setCompleteProfileUsername(opts.username ?? "");
                  setShowCompleteProfile(true);
                } else {
                  router.replace(destination);
                }
              }}
              onError={(code) => {
                setGeneralError(t(`auth.${code}`));
                setFieldErrors({});
              }}
              disabled={loading}
            />
          </div>
        )}

        <p className="mt-3 flex items-center justify-center gap-2 text-center text-sm leading-5 text-[#818181]">
          <span>{t("register.hasAccount")}</span>
          <button
            type="button"
            onClick={() => router.push(authHref("/login"))}
            className="text-[#3692f6] transition hover:text-[#106faa] hover:underline"
          >
            {t("register.loginLink")}
          </button>
        </p>

        <CompleteProfileDialog
          open={showCompleteProfile}
          initialUsername={completeProfileUsername}
          onClose={() => setShowCompleteProfile(false)}
          onSuccess={() => {
            setShowCompleteProfile(false);
            router.replace(destination);
          }}
        />
      </div>
    </AuthPageShell>
  );
}
