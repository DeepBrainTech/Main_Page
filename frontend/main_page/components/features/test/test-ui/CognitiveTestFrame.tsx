"use client";

import { useMixedQuestion, QuestRunContext } from "../quest/QuestRunContext";
import { useContext, useId, type ReactNode } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import Modal from "@/components/ui/Modal";
import styles from "./CognitiveTestFrame.module.css";

interface CognitiveTestFrameProps {
  title: string;
  current: number;
  challengeRound?: number;
  total: number;
  practice: boolean;
  hideTitle?: boolean;
  contentClassName?: string;
  onClose: () => void;
  onEscape?: () => void;
  children: ReactNode;
}

export default function CognitiveTestFrame({
  title, current, challengeRound, total, practice, hideTitle, contentClassName = "", onClose, onEscape, children,
}: CognitiveTestFrameProps) {
  const t = useTranslations("test");
  const titleId = useId();
  const mixed = useMixedQuestion();
  const quest = useContext(QuestRunContext);
  if (mixed) {
    current = mixed.number;
    total = mixed.total;
    practice = false;
  }

  return (
    <Modal fullScreen labelledBy={titleId} onClose={onClose} onEscape={onEscape}>
      <div className={`${styles.page} mx-auto flex w-full max-w-[53rem] flex-col px-4 font-app-body text-[#333] sm:px-6`}>
        <div className="grid grid-cols-[1.25rem_minmax(0,1fr)_2.5rem] items-center gap-4">
          <button
            type="button"
            className="-mx-3 grid size-11 place-items-center rounded-full hover:bg-neutral-100"
            aria-label={t(quest ? "quest.backToMap" : "gameHub.backToGames")}
            onClick={onClose}
          >
            <Image src="/test/sternberg-close.svg" alt="" width={20} height={20} />
          </button>
          <progress
            className={styles.progress}
            data-practice={practice}
            max={total}
            value={current}
            aria-label={t("questionProgress", { current, total })}
          />
          <span aria-hidden="true" className={`text-right font-medium tabular-nums ${practice ? "text-neutral-500" : "text-[#a05d29]"}`}>
            {current}/{total}
          </span>
        </div>

        <div className={`mx-auto flex w-full max-w-[45.5rem] flex-1 flex-col pt-4 sm:pt-6 ${contentClassName}`}>
          <h1 id={titleId} className={hideTitle && !mixed ? "sr-only" : "font-medium text-[#a05d29]"}>{title}</h1>
          {mixed && mixed.rounds > 1 && challengeRound !== 0 && (
            <p className="mt-1 text-sm font-medium tabular-nums text-[#a05d29]">
              {t("quest.challenge.round", { current: challengeRound ?? mixed.round, total: mixed.rounds })}
            </p>
          )}
          {children}
        </div>
      </div>
    </Modal>
  );
}
