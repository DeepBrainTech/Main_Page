"use client";

import { useParams } from "next/navigation";
import { useRouter } from "@/lib/i18n-navigation";
import { useTranslations } from "next-intl";
import type { GameEntry } from "@/config/brain-games";
import { apiFetch } from "@/lib/api-config";
import { authHref } from "@/lib/navigation";
import { getUserTimezone, postGamePlayedRecord } from "@/services/userApi";
import {
  DRCHEN_AI_URL,
  GAME_LAUNCH_BY_KEY,
  type AnalyticsGameLaunchEntry,
  type PortalLaunchKey,
  type TokenGameLaunchEntry,
} from "@/config/game-launch";

interface GameConfig {
  gameKey: string;
  apiEndpoint: string;
  gameUrl: string;
  sessionOnly?: boolean;
}

/**
 * Hook for game launching
 * Handles all game launch flows in one place
 */
export function useGameLauncher() {
  const router = useRouter();
  const params = useParams();
  const locale = params.locale as string;
  const tHome = useTranslations("dashboard");
  const tLearning = useTranslations("learning.home");

  const launchGame = async (config: GameConfig, tab?: Window) => {
    try {
      const response = await apiFetch(config.apiEndpoint, {
        method: config.sessionOnly ? "GET" : "POST",
        headers: config.sessionOnly ? undefined : {
          "Content-Type": "application/json",
          "X-User-Timezone": getUserTimezone(),
        },
      });

      if (response.status === 401) {
        tab?.close();
        const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        router.replace(authHref("/login", returnTo));
        return;
      }

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        if (body?.detail === "game_signing_not_configured") {
          throw new Error("gameSigningNotConfigured");
        }
        if (body?.detail === "AUTH_USER_DISABLED") {
          throw new Error("gameAccountDisabled");
        }
        if (response.status >= 500) throw new Error("gameServiceUnavailable");
        throw new Error("failedToStartGame");
      }

      const data = await response.json();
      const gameToken = data?.data?.game_token;
      const assets = data?.data?.assets ?? { coins: 0, diamonds: 0, flowers: 0 };
      if (!gameToken) {
        throw new Error("Invalid game token response");
      }

      const gameUrl = config.gameUrl;
      if (!gameUrl) {
        throw new Error(`Missing game URL config (${config.gameKey})`);
      }

      const fragment = new URLSearchParams({ token: gameToken, locale });
      if (!config.sessionOnly) {
        fragment.set("coins", String(assets.coins ?? 0));
        fragment.set("diamonds", String(assets.diamonds ?? 0));
        fragment.set("flowers", String(assets.flowers ?? 0));
      }

      (tab ?? window).location.href = `${gameUrl}#${fragment}`;
    } catch (error) {
      tab?.close();
      const code = error instanceof Error ? error.message : "failedToStartGame";
      const messageKey = code === "gameSigningNotConfigured" || code === "gameAccountDisabled" || code === "gameServiceUnavailable"
        ? code : "failedToStartGame";
      alert(tHome(messageKey));
    }
  };

  const launchTokenGame = (entry: TokenGameLaunchEntry) => {
    void launchGame({
      gameKey: entry.apiSlug,
      apiEndpoint: `/api/games/${entry.apiSlug}/token`,
      gameUrl: entry.gameUrl,
    });
  };

  const launchAnalyticsGame = (entry: AnalyticsGameLaunchEntry) => {
    void postGamePlayedRecord(entry.playedRecordKey).catch(() => {
      /* still open game; count may update on next rewards fetch */
    });
    window.location.href = entry.gameUrl;
  };

  const launchByKey = (key: PortalLaunchKey) => {
    const entry = GAME_LAUNCH_BY_KEY[key];
    if (entry.kind === "token") {
      launchTokenGame(entry);
    } else {
      launchAnalyticsGame(entry);
    }
  };

  return {
    launchByKey,
    async launchTutor() {
      const { hostname } = window.location;
      const isLocalHost = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
      if (!DRCHEN_AI_URL && !isLocalHost) {
        alert(tLearning("studyTools.ai.unavailable"));
        return;
      }

      // Open the tab during the click, before the asynchronous token request.
      const tab = window.open("about:blank", "_blank");
      if (!tab) {
        alert(tLearning("studyTools.ai.popupBlocked"));
        return;
      }
      tab.opener = null;

      const tutorOrigin = DRCHEN_AI_URL || `http://${hostname}:5173`;
      await launchGame({
        gameKey: "drchenai",
        apiEndpoint: "/api/games/drchenai/session",
        gameUrl: `${tutorOrigin.replace(/\/+$/, "")}/portal-launch`,
        sessionOnly: true,
      }, tab);
    },
    launchEntry: (entry: GameEntry) => {
      if (entry.launchKey !== "external") {
        launchByKey(entry.launchKey);
      } else if (entry.externalUrl) {
        void postGamePlayedRecord(entry.key).catch(() => {});
        window.location.href = entry.externalUrl;
      }
    },
  };
}
