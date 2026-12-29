"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import type { SternbergLevel, SternbergResult, SternbergResults } from "./sternbergMemoryMetrics";

const Context = createContext<{
  results: SternbergResults;
  recordResult: (level: SternbergLevel, result: SternbergResult) => void;
} | null>(null);

export function SternbergResultsProvider({ children }: { children: ReactNode }) {
  const [results, setResults] = useState<SternbergResults>({});

  const recordResult = useCallback((level: SternbergLevel, result: SternbergResult) => {
    setResults((previous) => ({ ...previous, [level]: result }));
  }, []);

  return (
    <Context.Provider value={{ results, recordResult }}>
      {children}
    </Context.Provider>
  );
}

export function useSternbergResults() {
  return useContext(Context);
}
