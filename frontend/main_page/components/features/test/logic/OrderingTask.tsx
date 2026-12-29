import { useRef, type PointerEvent } from "react";
import { useTranslations } from "next-intl";
import { Picture } from "./TransitiveCards";
import type { TransitiveQuestion } from "./transitiveBank";
import styles from "./TransitiveInference.module.css";

export default function OrderingTask({ question, order, onChange }: {
  question: Extract<TransitiveQuestion, { type: "order" }>;
  order: (string | null)[];
  onChange: (order: (string | null)[]) => void;
}) {
  const t = useTranslations("test.logic");
  const drag = useRef<{ name: string; x: number; y: number } | null>(null);
  const dragged = useRef(false);

  function place(name: string, index: number) {
    const next = [...order];
    next[index] = name;
    onChange(next);
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, name: string) {
    dragged.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { name, x: event.clientX, y: event.clientY };
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    const start = drag.current;
    drag.current = null;
    if (!start || Math.hypot(start.x - event.clientX, start.y - event.clientY) < 6) return;
    dragged.current = true;
    const slot = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-slot]");
    if (slot) place(start.name, Number(slot.dataset.slot));
  }

  return (
    <div className={styles.order}>
      <p>{t("orderHint")}</p>
      <div className={styles.choices}>
        {question.choices.map(name => (
          <button type="button" className={styles.choice} key={name} disabled={order.includes(name)}
            onPointerDown={event => startDrag(event, name)} onPointerUp={endDrag}
            onPointerCancel={() => { drag.current = null; }}
            onClick={event => {
              if (event.detail === 0 || !dragged.current) place(name, order.indexOf(null));
            }}>
            <Picture name={name} question={question} />
          </button>
        ))}
      </div>
      <div className={styles.card}>
        {question.choices.map((_, index) => (
          <span key={index} className={styles.item}>
            {index > 0 && <span className={styles.arrow} aria-hidden="true" />}
            <button type="button" data-slot={index} className={styles.slot}
              disabled={!order[index]} onClick={() => onChange(order.map((item, i) => i === index ? null : item))}
              aria-label={order[index] ? t("removePicture", { name: t(`pictures.${order[index]}`) }) : t("emptySlot", { index: index + 1 })}>
              {order[index] && <Picture name={order[index]} question={question} />}
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}
