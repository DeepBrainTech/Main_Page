"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type TestChromeScreen = "intro" | "active";

export interface TestChromeState {
  screen: TestChromeScreen;
  questionCurrent?: number;
  questionTotal?: number;
  /** Display string e.g. "03:00" */
  timerLabel?: string;
}

const DEFAULT_CHROME: TestChromeState = { screen: "intro" };

interface TestChromeContextValue {
  chrome: TestChromeState;
  setChrome: (state: TestChromeState) => void;
}

const TestChromeContext = createContext<TestChromeContextValue | null>(null);

export function TestChromeProvider({ children }: { children: ReactNode }) {
  const [chrome, setChrome] = useState<TestChromeState>(DEFAULT_CHROME);
  const value = useMemo(() => ({ chrome, setChrome }), [chrome]);

  return <TestChromeContext.Provider value={value}>{children}</TestChromeContext.Provider>;
}

export function useTestChrome() {
  const ctx = useContext(TestChromeContext);
  if (!ctx) throw new Error("useTestChrome must be used within TestChromeProvider");
  return ctx;
}

/** Publishes the current game's progress to the shared frame. */
export function useReportTestChrome(state: TestChromeState) {
  const { setChrome } = useTestChrome();
  const { screen, questionCurrent, questionTotal, timerLabel } = state;

  useEffect(() => {
    setChrome({ screen, questionCurrent, questionTotal, timerLabel });
  }, [screen, questionCurrent, questionTotal, timerLabel, setChrome]);
}

export function formatTimerMmSs(ms: number) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
