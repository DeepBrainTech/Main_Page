"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { Link, usePathname } from "@/lib/i18n-navigation";

export default function LandingHeader() {
  const t = useTranslations("figmaHome");
  const tCommon = useTranslations("common");
  const isHome = usePathname() === "/";
  const navLink = "inline-flex min-h-11 items-center hover:text-[#045e96] aria-[current=page]:font-medium";
  const authLink = "inline-flex h-[45px] items-center justify-center rounded-xl px-2 text-sm font-medium sm:w-[120px] sm:text-lg";

  return (
    <header className="font-app-body relative z-40 bg-white text-black">
      <div className="mx-auto grid max-w-[120rem] grid-cols-1 min-[390px]:grid-cols-[auto_1fr] items-center gap-y-2 px-3 py-3 sm:px-8 lg:h-[100px] lg:grid-cols-[1fr_auto_1fr] lg:py-0">
        <Link href="/" className="flex w-fit items-center gap-2.5">
          <span className="relative h-10 w-[42px] overflow-hidden sm:h-[60px] sm:w-[63px]">
            <Image
              src="/landing/blog/brand.png"
              alt=""
              width={200}
              height={150}
              priority
              className="absolute left-[-114.91%] top-[-17.04%] h-[249.58%] w-[316.34%] max-w-none"
            />
          </span>
          <span className="leading-none">
            <span className="block bg-gradient-to-r from-[#106faa] to-[#0075ff] bg-clip-text font-['Baloo'] text-lg text-transparent sm:text-[1.625rem]">DeepBrain</span>
            <span className="mt-1 block font-['Baloo_2'] text-xs font-medium text-[#002c42] sm:text-[1.08rem]">Technology</span>
          </span>
        </Link>
        <nav aria-label={t("navigation")} className="row-start-3 min-[390px]:col-span-2 min-[390px]:row-start-2 flex flex-wrap items-center justify-center gap-x-10 text-lg lg:col-span-1 lg:row-start-auto lg:gap-x-16 lg:text-xl xl:gap-x-20">
          <Link href="/" aria-current={isHome ? "page" : undefined} className={navLink}>{t("navHome")}</Link>
          {isHome ? (
            <a href="#plans" className={navLink}>{t("navPlans")}</a>
          ) : (
            <Link href="/#plans" className={navLink}>{t("navPlans")}</Link>
          )}
          <Link href="/blog" aria-current={!isHome ? "page" : undefined} className={navLink}>{t("blog")}</Link>
        </nav>
        <div className="flex items-center justify-center min-[390px]:justify-end gap-1 sm:gap-3">
          <LanguageSwitcher />
          <Link href="/register" className={`${authLink} bg-[#edf4fc] text-[#045e96] hover:bg-[#e0e7ff]`}>{t("navSignUp")}</Link>
          <Link href="/login" className={`${authLink} bg-[#045e96] text-white hover:bg-[#034d7b]`}>{tCommon("login")}</Link>
        </div>
      </div>
    </header>
  );
}
