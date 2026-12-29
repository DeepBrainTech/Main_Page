"use client";

import Quest from "@/components/features/test/quest/Quest";
import { SternbergResultsProvider } from "@/components/features/test/memory/SternbergResultsContext";

export default function TestPage() {
  return (
    <SternbergResultsProvider>
      <Quest />
    </SternbergResultsProvider>
  );
}
