import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import TestRunner from "../TestRunner";
import { MixedQuestionContext, type QuestResult } from "./QuestRunContext";
import { drawChallenge, type QuestStage } from "./questWorlds";
import ChallengeIntro from "./ChallengeIntro";

interface Props {
  stage: QuestStage;
  onFinish: (result: QuestResult) => void;
  onClose: () => void;
}

export default function MixedChallenge({ stage, onFinish, onClose }: Props) {
  const t = useTranslations("test");
  const dimension = useTranslations("dimensions");
  const format = useFormatter();
  const [groups] = useState(() => drawChallenge(stage));
  const [phase, setPhase] = useState<"overview" | "ready" | "countdown" | "playing">("overview");
  const [seconds, setSeconds] = useState(3);
  const [scores, setScores] = useState<number[]>([]);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const started = useRef<number | null>(null);
  const elapsed = useRef(0);
  const index = scores.length;
  const group = groups[index];

  function start() {
    started.current = performance.now();
    setPhase("playing");
  }

  useEffect(() => {
    if (phase !== "countdown") return;
    const timer = window.setTimeout(() => {
      if (seconds > 1) setSeconds(seconds - 1);
      else start();
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [phase, seconds]);

  function prepare() {
    if (phase === "overview") return setPhase("ready");
    if (!group.timed) return start();
    setSeconds(3);
    setPhase("countdown");
  }

  function finish(score: number) {
    if (started.current === null) return;
    elapsed.current += performance.now() - started.current;
    started.current = null;
    const results = [...scores, score];
    if (results.length < groups.length) {
      setScores(results);
      setAnswers([]);
      setPhase("ready");
      return;
    }

    const overall = results.reduce((sum, value) => sum + value, 0) / results.length;
    const stars = [0.6, 0.75, 0.9].filter(limit => overall + Number.EPSILON >= limit).length;
    const percent = (value: number) => format.number(value, { style: "percent", maximumFractionDigits: 1 });
    const duration = Math.round(elapsed.current / 1000);
    const byGame = new Set(groups.map(item => item.dimension)).size === 1;
    onFinish({
      stars, total: groups.length, correct: results.filter(value => value === 1).length, averageMs: null,
      presentation: {
        subtitle: <p className="text-center">{groups.map(item => t(item.game.title)).join(" · ")}</p>,
        summary: [
          [t("quest.challenge.score"), percent(overall)],
          [t("quest.challenge.completed"), `${results.length} / ${groups.length}`],
          [t("quest.challenge.time"), `${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, "0")}`],
        ],
        details: groups.map((item, i) => [
          byGame ? t(item.game.title) : dimension(item.dimension), percent(results[i]),
        ]),
        notice: stars === 0 ? t("quest.challenge.encourage") : undefined,
      },
    });
  }

  function answer(correct: boolean) {
    const next = [...answers, correct];
    if (next.length === group.rounds) {
      finish(next.filter(Boolean).length / group.rounds);
      return true;
    }
    setAnswers(next);
    return false;
  }

  if (phase !== "playing") {
    return <ChallengeIntro key={phase} stage={stage} groups={groups} index={index} phase={phase}
      seconds={seconds} onContinue={prepare} onClose={onClose} />;
  }

  return (
    <MixedQuestionContext.Provider value={{
      number: index + 1, total: groups.length, rounds: group.rounds, round: answers.length + 1, answer, finish,
      excludeTime(ms) {
        if (started.current !== null) started.current += ms;
      },
    }}>
      <TestRunner game={group.game} level={stage.level} onComplete={onClose} />
    </MixedQuestionContext.Provider>
  );
}
