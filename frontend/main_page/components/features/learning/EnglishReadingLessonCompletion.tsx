import Image from "next/image";
import { useTranslations } from "next-intl";
import type { Ref } from "react";
import styles from "./EnglishReadingWritingCourse.module.css";

type ConfettiPiece = {
  asset: string;
  width: number;
  height: number;
  left: number;
  top: number;
  transform?: string;
};

const leftConfetti: ConfettiPiece[] = [
  { asset: "pink-dot", width: 6, height: 6, left: 54, top: 0 },
  { asset: "pink-dot", width: 6, height: 6, left: 77, top: 155 },
  { asset: "gold-confetti-left", width: 17, height: 14, left: 70, top: 30 },
  { asset: "blue-triangle-left", width: 15, height: 16, left: 75, top: 89 },
  { asset: "pink-confetti-left", width: 18, height: 21, left: 13, top: 108 },
  { asset: "gold-curl", width: 32.0001, height: 12.839, left: 51, top: 135 },
  { asset: "gold-ribbon", width: 57.1447, height: 30.944, left: 11.55, top: 65.45, transform: "rotate(-160.82deg) scaleY(-1)" },
  { asset: "blue-ribbon-left", width: 53.3156, height: 25.9861, left: 12.64, top: 24.82, transform: "rotate(-33.54deg)" },
];

const rightConfetti: ConfettiPiece[] = [
  { asset: "gold-ribbon", width: 57.1447, height: 30.944, left: 21.77, top: 65.45, transform: "rotate(-19.18deg)" },
  { asset: "blue-ribbon-right", width: 62.3906, height: 62.3906, left: 16.04, top: 12.04, transform: "rotate(-146.46deg) scaleY(-1)" },
  { asset: "pink-confetti-right", width: 15, height: 12, left: 4, top: 12 },
  { asset: "blue-triangle-right", width: 16, height: 17, left: 47, top: 0 },
  { asset: "gold-confetti-right", width: 19, height: 21, left: 30, top: 116 },
  { asset: "blue-dot", width: 8, height: 7.5, left: 51, top: 150 },
  { asset: "blue-curl", width: 16.001, height: 31.001, left: -2, top: 78 },
];

function Confetti({ pieces, className }: { pieces: ConfettiPiece[]; className: string }) {
  return (
    <div aria-hidden="true" className={`relative ${className}`}>
      {pieces.map(({ asset, width, height, left, top, transform }) => (
        <Image
          key={`${asset}-${top}`}
          src={`/learning/english-reading-writing/lesson-completion-${asset}.svg`}
          alt=""
          width={Math.ceil(width)}
          height={Math.ceil(height)}
          className="absolute"
          style={{ width, height, left, top, transform }}
        />
      ))}
    </div>
  );
}

export default function EnglishReadingLessonCompletion({ headingRef }: { headingRef: Ref<HTMLHeadingElement> }) {
  const t = useTranslations("learning.home");

  return (
    <div className={styles.lessonCompletion}>
      <div className={styles.lessonCompletionMessage}>
        <Confetti pieces={leftConfetti} className={styles.lessonCompletionLeft} />
        <h2 ref={headingRef} tabIndex={-1} className={styles.lessonCompletionTitle}>
          {t("lessonCompleted")}
        </h2>
        <Confetti pieces={rightConfetti} className={styles.lessonCompletionRight} />
      </div>
    </div>
  );
}
