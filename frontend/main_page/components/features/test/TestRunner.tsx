"use client";

import { TestChromeProvider, TestRunnerShell } from "./test-ui";
import { useAuthedUser } from "@/components/layout/AuthedUserContext";
import type { TestGame, TestLevel } from "./testGames";

interface TestRunnerProps {
  game: TestGame;
  level: TestLevel;
  onComplete: () => void;
}

export default function TestRunner({ game, level, onComplete }: TestRunnerProps) {
  const { Component } = game;
  const { dateOfBirth } = useAuthedUser();

  if (game.fullScreen) {
    return <Component level={level} dateOfBirth={dateOfBirth} onComplete={onComplete} />;
  }

  return (
    <TestChromeProvider>
      <TestRunnerShell>
        <Component
          directPlay
          level={level}
          onComplete={onComplete}
        />
      </TestRunnerShell>
    </TestChromeProvider>
  );
}
