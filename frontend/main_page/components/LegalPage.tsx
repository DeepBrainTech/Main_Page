import { getTranslations } from "next-intl/server";
import { Link } from "@/lib/i18n-navigation";

const sections = {
  terms: ["account", "learning", "conduct", "billing", "cancel", "access"],
  cookies: ["session", "language", "storage", "providers", "controls"],
} as const;

const contactEmail = "info@deepbrainacademy.org";
const linkStyle = "text-sky-800 underline underline-offset-4 hover:text-sky-950 dark:text-sky-300";

export default async function LegalPage({ policy }: { policy: keyof typeof sections }) {
  const t = await getTranslations();
  const isTerms = policy === "terms";
  const heading = isTerms ? t("settings.termsOfService") : t("settings.cookiePolicy");

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-8 text-zinc-800 dark:bg-black dark:text-zinc-200 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <Link href="/" className={linkStyle}>{t("privacyPolicy.backToHome")}</Link>
        <article className="mt-6 rounded-lg border border-zinc-200 bg-white p-5 leading-7 shadow-sm sm:p-10 dark:border-zinc-800 dark:bg-zinc-950">
          <h1 className="text-3xl font-bold">{heading}</h1>
          <p className="mt-3 text-sm font-medium text-amber-800 dark:text-amber-300">{t("legal.draft")}</p>
          <p className="mt-5">{t(`legal.${policy}.intro`)}</p>
          {sections[policy].map((id) => (
            <section key={id} className="mt-7">
              <h2 className="mb-2 text-xl font-semibold">{t(`legal.${policy}.${id}.title`)}</h2>
              <p>{t(`legal.${policy}.${id}.body`)}</p>
              {id === "providers" && (
                <p className="mt-2 flex flex-wrap gap-x-6">
                  <a className={linkStyle} href="https://policies.google.com/technologies/cookies">Google</a>
                  <a className={linkStyle} href="https://stripe.com/legal/cookies-policy">Stripe</a>
                </p>
              )}
            </section>
          ))}
          <p className="mt-8 border-t border-zinc-200 pt-5">
            {t("legal.contact")}{" "}
            <a href={`mailto:${contactEmail}`} className={`${linkStyle} break-all`}>{contactEmail}</a>
          </p>
          <nav aria-label={t("settings.legalLinksAria")} className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/privacy-policy" className={linkStyle}>{t("settings.privacyPolicy")}</Link>
            <Link href={isTerms ? "/cookie-policy" : "/terms-of-service"} className={linkStyle}>
              {isTerms ? t("settings.cookiePolicy") : t("settings.termsOfService")}
            </Link>
          </nav>
        </article>
      </div>
    </main>
  );
}
