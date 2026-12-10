"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { DRCHEN_AI_URL } from "@/config/game-launch";
import { apiFetch } from "@/lib/api-config";
import { useRouter } from "@/lib/i18n-navigation";
import { authHref } from "@/lib/navigation";

export default function TutorLaunchPage() {
  const router = useRouter();
  const { locale } = useParams<{ locale: string }>();
  const t = useTranslations("learning.home.studyTools.ai");
  const loading = useTranslations("common");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function launch() {
      try {
        const { hostname, pathname, search } = window.location;
        const local = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
        const target = new URL("/portal-launch", DRCHEN_AI_URL || (local ? `http://${hostname}:5173` : ""));
        const response = await apiFetch("/api/games/drchenai/session", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (response.status === 401) {
          router.replace(authHref("/login", pathname + search));
          return;
        }
        if (!response.ok) throw new Error("Tutor sign-in failed");
        const token = (await response.json())?.data?.game_token;
        if (typeof token !== "string" || !token) throw new Error("Missing tutor session");
        const next = new URLSearchParams(search).get("next") ?? "/";
        target.hash = new URLSearchParams({ token, locale, next }).toString();
        if (!controller.signal.aborted) window.location.replace(target.href);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }

    void launch();
    return () => controller.abort();
  }, [locale, router]);

  return <p role="status" className="p-6">{failed ? t("unavailable") : loading("loading")}</p>;
}
