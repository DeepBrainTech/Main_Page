"use client";

import { useCallback, useEffect, useState } from "react";
import type { CognitiveDimensionKey } from "@/types/cognitive";
import { DEFAULT_RADAR_SCORES } from "@/config/dimensions";
import { fetchCognitiveScores } from "@/services/userApi";

/** Loads the cognitive scores displayed on the dashboard. */
export function useCognitiveScores() {
  const [scores, setScores] = useState<Record<CognitiveDimensionKey, number>>(DEFAULT_RADAR_SCORES);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchCognitiveScores();
      setScores({
        memory: data.memory ?? 0,
        logic: data.logic ?? 0,
        focus: data.focus ?? 0,
        reaction: data.reaction ?? 0,
        strategy: data.strategy ?? 0,
        spatial: data.spatial ?? 0,
      });
    } catch {
      // Keep the default scores when the request fails.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { scores, loading, refresh: load };
}
