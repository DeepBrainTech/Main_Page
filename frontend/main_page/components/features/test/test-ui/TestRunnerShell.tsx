"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useTestChrome } from "./TestChromeContext";
import { testBadgeClass, testShellClass } from "./testTheme";

export default function TestRunnerShell({ children }: { children: ReactNode }) {
  const t = useTranslations("test");
  const { chrome } = useTestChrome();
  const { questionCurrent, questionTotal } = chrome;

  return (
    <section className={testShellClass}>
      {questionCurrent != null && questionTotal != null && (
        <p className={`mb-4 ${testBadgeClass}`}>
          {t("questionProgress", { current: questionCurrent, total: questionTotal })}
        </p>
      )}
      <div className="test-typography w-full">{children}</div>
    </section>
  );
}
