"use client";

import { useEffect, useState } from "react";
import { withRankChanges } from "@/lib/leaderboardTrends";
import { fetchLeaderboards, type LeaderboardEntry } from "@/services/leaderboardApi";
import { LEADERBOARD_REFRESH } from "@/services/notificationsApi";

type Boards = Record<string, LeaderboardEntry[]>;

export function useLiveLeaderboard() {
  const [boards, setBoards] = useState<Boards | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let previous: Boards | undefined;
    let viewer: number | undefined;
    let running = false;
    let pending = false;
    let timer: number | undefined;

    function schedule(delay = 250) {
      if (controller.signal.aborted || document.hidden) return;
      if (running) {
        pending = true;
      } else if (timer === undefined) {
        timer = window.setTimeout(load, delay);
      }
    }

    async function load() {
      timer = undefined;
      if (document.hidden) return;
      running = true;
      let retry = false;
      try {
        const signal = typeof AbortSignal.any === "function" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) : controller.signal;
        const data = await fetchLeaderboards(signal);
        if (controller.signal.aborted || document.hidden) return;
        previous = withRankChanges(data.viewer_id, data.boards, viewer === data.viewer_id ? previous : undefined);
        viewer = data.viewer_id;
        setBoards(previous);
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) {
          setFailed(true);
          retry = true;
        }
      } finally {
        running = false;
        if (pending || retry) schedule(pending ? 250 : 10000);
        pending = false;
      }
    }

    const refresh = () => schedule();
    window.addEventListener(LEADERBOARD_REFRESH, refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    schedule(0);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener(LEADERBOARD_REFRESH, refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  return { totalList: boards?.total ?? [], byDimension: boards ?? {}, loading: !boards && !failed, failed };
}
