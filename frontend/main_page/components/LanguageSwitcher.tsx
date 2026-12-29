"use client";

import { useState } from "react";
import Image from "next/image";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/lib/i18n-navigation";
import { setNextLocaleCookie } from "@/lib/locale-cookie";
import { currentHref } from "@/lib/navigation";

export default function LanguageSwitcher() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const currentLocale = params.locale as string;
  const tCommon = useTranslations("common");
  const [isOpen, setIsOpen] = useState(false);

  const switchLanguage = (newLocale: string) => {
    setNextLocaleCookie(newLocale);
    setIsOpen(false);
    router.replace(currentHref(pathname || "/"), { locale: newLocale, scroll: false });
  };

  const currentLocaleLabel =
    currentLocale === "zh" ? tCommon("localeZh") : tCommon("localeEn");

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="font-app-body inline-flex h-11 items-center justify-center gap-1 rounded-lg px-1 text-base font-normal text-[#101010] transition hover:bg-slate-50 sm:gap-2 sm:px-5"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={`${tCommon("localeZh")} / ${tCommon("localeEn")} · ${currentLocaleLabel}`}
      >
        {currentLocale === "zh" ? (
          <span aria-hidden="true">🇨🇳</span>
        ) : (
          <Image src="/landing/blog/en.svg" width={20} height={20} alt="" />
        )}
        <span className="leading-none">{currentLocale.toUpperCase()}</span>
        <Image
          src="/landing/blog/chevron.svg"
          width={20}
          height={20}
          alt=""
          className={isOpen ? "rotate-180" : ""}
        />
      </button>
      {isOpen && (
        <div role="menu" className="font-app-body absolute left-0 top-[calc(100%+0.375rem)] z-50 min-w-28 overflow-hidden rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
          {["en", "zh"].map((locale) => (
            <button
              key={locale}
              type="button"
              role="menuitem"
              onClick={() => switchLanguage(locale)}
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-[#1c1917] transition hover:bg-[#edf4fa]"
            >
              <span aria-hidden="true">{locale === "zh" ? "🇨🇳" : "🇺🇸"}</span>
              {locale === "zh" ? tCommon("localeZh") : tCommon("localeEn")}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
