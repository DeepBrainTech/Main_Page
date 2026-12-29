import { useTranslations } from "next-intl";
import type { TransitiveQuestion } from "./transitiveBank";
import styles from "./TransitiveInference.module.css";

export function Picture({ question, name }: { question: TransitiveQuestion; name: string }) {
  const t = useTranslations("test.logic.pictures");
  const column = question.pictures.indexOf(name);
  const row = Number(question.id.split("-")[1]) - 1;
  const rows = question.level === 0 ? 3 : 30;
  return (
    <span role="img" aria-label={t(name)} className={styles.picture} style={{
      backgroundImage: `url(/test/transitive/${question.level}.webp)`,
      backgroundSize: `700% ${rows * 100}%`,
      backgroundPosition: `${column * 100 / 6}% ${row * 100 / (rows - 1)}%`,
    }} />
  );
}

export function Relation({ question, items, reverse, prompt, correct }: {
  question: TransitiveQuestion;
  items: string[];
  reverse?: boolean;
  prompt?: boolean;
  correct?: boolean;
}) {
  const t = useTranslations("test.logic");
  const { format } = question;
  const vertical = format === "down" && !prompt;
  const ordered = reverse ? [...items].reverse() : items;
  return (
    <span className={styles.card} data-vertical={vertical} data-correct={correct} data-format={format}>
      {ordered.map((name, index) => (
        <span key={name} className={styles.item}>
          {index > 0 && prompt && index === 1 && <span className={styles.unknown}>?</span>}
          {index > 0 && !prompt && format === "larger" && <span className={styles.larger}>&gt;</span>}
          {index > 0 && !prompt && format === "right" && (
            <span className={styles.arrow} data-reverse={reverse} role="img"
              aria-label={t(reverse ? "left" : "right")} />
          )}
          {index > 0 && vertical && <span className={styles.arrow} role="img" aria-label={t("down")} />}
          <span className={styles.item} data-rank={format === "rank" ? index + 1 : undefined}>
            <Picture question={question} name={name} />
          </span>
        </span>
      ))}
    </span>
  );
}

export function Chain({ slots, position }: { slots: number; position: number }) {
  return (
    <div className={styles.card}>
      {Array.from({ length: slots }, (_, index) => (
        <span className={styles.item} key={index}>
          {index > 0 && <span className={styles.arrow} aria-hidden="true" />}
          {position === index + 1 ? <span className={styles.unknown}>?</span> : <span className={styles.slot} />}
        </span>
      ))}
    </div>
  );
}

export function Premises({ question }: { question: TransitiveQuestion }) {
  return (
    <div className={styles.premises} data-count={question.premises.length} data-format={question.format}>
      {question.premises.map((items, index) => (
        <Relation key={index} question={question} items={items} reverse={question.reverse?.includes(index)} />
      ))}
    </div>
  );
}
