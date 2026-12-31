"use client";

import { getShopProducts, type ShopOffer } from "@/services/billingApi";
import { notifyRewardsUpdated } from "@/lib/reward-events";
import Image from "next/image";
import ShopProductCard from "@/components/features/shop/ShopProductCard";
import { shopProducts, type CoinBundleId, type DiamondBundleId, type ShopBundleId } from "@/constants/shopProducts";
import { createCoinCheckoutSession, createDiamondCheckoutSession } from "@/services/userApi";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

type ShopCheckoutError = "checkoutFailed" | "stripeNotConfigured" | "generic";

export default function ShopPage() {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tNav = useTranslations("nav");
  const tShop = useTranslations("shop");
  const [redirectingProductId, setRedirectingProductId] = useState<string | null>(null);
  const [error, setError] = useState<ShopCheckoutError | null>(null);
  const [successMessage, setSuccessMessage] = useState<"checkoutSuccess" | "checkoutCanceled" | null>(null);

  useEffect(() => {
    const checkout = searchParams.get("checkout");
    if (checkout === "success") {
      setSuccessMessage("checkoutSuccess");
      setError(null);
      router.replace(pathname);
    } else if (checkout === "canceled") {
      setSuccessMessage("checkoutCanceled");
      setError(null);
      router.replace(pathname);
    }
  }, [searchParams, pathname, router]);

  const [offers, setOffers] = useState<ShopOffer[]>([]);
  useEffect(() => {
    let controller: AbortController | undefined;
    const refresh = () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      void getShopProducts(signal).then(items => {
        if (!signal.aborted) setOffers(items);
      }).catch(() => {
        if (!signal.aborted) setOffers([]);
      });
      if (successMessage === "checkoutSuccess") notifyRewardsUpdated();
    };
    refresh();
    const timers = successMessage === "checkoutSuccess"
      ? [1500, 5000, 12000].map(ms => window.setTimeout(refresh, ms)) : [];
    window.addEventListener("focus", refresh);
    return () => {
      controller?.abort();
      timers.forEach(timer => window.clearTimeout(timer));
      window.removeEventListener("focus", refresh);
    };
  }, [successMessage]);

  const handlePurchase = async (productId: ShopBundleId, kind: "diamond" | "coin") => {
    if (redirectingProductId) return;
    setError(null);
    setSuccessMessage(null);
    setRedirectingProductId(productId);
    try {
      const url =
        kind === "coin"
          ? await createCoinCheckoutSession({ bundle_id: productId as CoinBundleId, locale })
          : await createDiamondCheckoutSession({ bundle_id: productId as DiamondBundleId, locale });
      window.location.href = url;
    } catch (e) {
      const detail = e instanceof Error ? e.message : "checkout_failed";
      setError(detail === "stripe_not_configured" || detail === "stripe_price_not_configured" ? "stripeNotConfigured" : "checkoutFailed");
      setRedirectingProductId(null);
    }
  };

  return (
    <section className="min-h-[calc(100vh-7rem)] space-y-8 pb-8">
      <div className="font-app-body text-xl font-semibold leading-5 text-sky-700">{tNav("shop")}</div>

      {successMessage ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-center font-app-body text-sm font-medium text-emerald-700">
          {tShop(successMessage)}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-center font-app-body text-sm text-red-600" role="alert">
          {tShop(`errors.${error}`)}
        </p>
      ) : null}

      {offers.some(item => item.bonus_type) && (
        <p className="flex items-center justify-center gap-3 rounded-2xl bg-linear-to-r from-sky-100/60 via-white/90 to-sky-100/60 px-4 py-3 font-app-body text-base font-medium leading-snug text-sky-800 ring-1 ring-inset ring-white/80">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-linear-to-br from-sky-400 to-blue-600 shadow-sm">
            <Image src="/landing/pricing/gift.svg" alt="" width={22} height={22} />
          </span>
          <span>{tShop.rich("bonusDescription", {
            highlight: text => <strong className="font-bold text-blue-600">{text}</strong>,
          })}</span>
        </p>
      )}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-5">
        {shopProducts.map((product) => {
          const offer = offers.find(item => item.bundle_id === product.id);
          const title = offer?.bonus_type
            ? tShop("totalAmount", { total: offer.total_amount })
            : tShop(product.titleKey);

          return (
            <ShopProductCard
              key={product.id}
              title={title}
              price={offer ? `$ ${(offer.price_cents / 100).toFixed(2)}` : tShop(product.priceKey)}
              promotion={offer?.bonus_type ? tShop(offer.bonus_type === "annual" ? "annualBonus" : "firstBonus") : undefined}
              bonus={offer?.bonus_type ? tShop("bonusAmount", { bonus: offer.bonus_amount }) : undefined}
              base={offer?.bonus_type ? (offer.total_amount - offer.bonus_amount).toLocaleString(locale) : undefined}
              iconSrc={product.iconSrc}
              iconAlt=""
              badge={product.badgeKey ? tShop(product.badgeKey) : undefined}
              disabled={Boolean(redirectingProductId)}
              onPurchase={() => void handlePurchase(product.id, product.kind)}
            />
          );
        })}
      </div>
    </section>
  );
}
