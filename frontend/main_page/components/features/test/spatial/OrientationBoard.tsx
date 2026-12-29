import Image from "next/image";
import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { useTranslations } from "next-intl";
import { angle, bearing, type Landmark, type Question } from "./orientationBank";
import styles from "./SpatialOrientation.module.css";

const assets = "/test/orientation";
const center = { x: 200, y: 193.4 };
const dimensions = {
  flower: [31, 54], pillow: [39, 43], basket: [57, 46], candle: [29, 48],
  book: [43, 43], vase: [26, 45], star: [43, 42],
};
const smallDimensions = { flower: [20, 34], book: [28, 28], star: [27, 26] };

function Icon({ name, small = false }: { name: Landmark; small?: boolean }) {
  const compact = small && (name === "flower" || name === "book" || name === "star");
  const [width, height] = compact ? smallDimensions[name] : dimensions[name];
  return <Image src={`${assets}/${name}${compact ? "-small" : ""}.svg`} alt="" draggable={false}
    width={width} height={height} loading="eager" />;
}

function Label({ name, position }: { name: Landmark; position: string }) {
  const t = useTranslations("test.orientation");
  return <span className={styles.label} data-position={position}>
    <Icon name={name} small />{t(name)}
  </span>;
}

export default function OrientationBoard({ question, selected, onSelect, correct, disabled, tutorial }: {
  tutorial?: boolean;
  disabled?: boolean;
  question: Question;
  selected: number | null;
  onSelect: (value: number) => void;
  correct?: number;
}) {
  const t = useTranslations("test.orientation");
  const [dragging, setDragging] = useState(false);
  const locked = disabled || (!tutorial && correct !== undefined);

  function point(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const scale = 400 / rect.width;
    return { x: (event.clientX - rect.left) * scale, y: (event.clientY - rect.top) * scale };
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (locked || !event.isPrimary || event.button !== 0) return;
    const pos = point(event);
    const distance = Math.hypot(pos.x - center.x, pos.y - center.y);
    if (distance > 156) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    if (distance >= 18) {
      onSelect(angle(bearing(center, pos)));
    }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId) || locked) return;
    const pos = point(event);
    if (Math.hypot(pos.x - center.x, pos.y - center.y) >= 18) {
      onSelect(angle(bearing(center, pos)));
    }
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (locked) return;
    const change = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
    if (!change) return;
    event.preventDefault();
    onSelect(angle((selected ?? 0) + change * (event.shiftKey ? 10 : 1)));
  }

  return (
    <div className={styles.board}>
      <div className={styles.map} role="img" aria-label={t("map")}>
        {Object.entries(question.scene).map(([name, pos]) => (
          <span key={name} style={{ left: `${pos.x / 4}%`, top: `${pos.y / 4}%` }}>
            <Icon name={name as Landmark} />
          </span>
        ))}
      </div>
      <div className={styles.dial} data-locked={locked} data-dragging={dragging} data-tutorial={tutorial}
        style={selected === null ? undefined : { "--direction": `${selected}deg` } as CSSProperties}
        role="slider" tabIndex={locked ? -1 : 0}
        aria-label={t("direction")} aria-disabled={locked}
        aria-valuemin={0} aria-valuemax={359.9} aria-valuenow={selected ?? 0}
        aria-valuetext={selected === null ? t("unselected") : `${selected}°`}
        onPointerDown={start} onPointerMove={move} onPointerUp={move}
        onLostPointerCapture={() => setDragging(false)} onKeyDown={keyDown}>
        <Image className={styles.ring} src={`${assets}/ring.svg`} alt="" width={257} height={257} loading="eager" />
        <Image className={styles.arrow} src={`${assets}/arrow.svg`} alt="" width={132} height={8} loading="eager" />
        <Label name={question.facing} position="facing" />
        <Label name={question.standing} position="standing" />
        {selected !== null && <Label name={question.target} position="target" />}
        {!locked && (
          <Image className={styles.dot} src={`${assets}/dot.svg`} alt="" width={36} height={36} loading="eager" />
        )}
        {selected !== null && (
          <span className={styles.ray} style={{ transform: "rotate(calc(var(--direction) - 90deg))" }}>
            <Image className={styles.line} src={`${assets}/line.svg`} alt="" width={134} height={16} draggable={false} />
          </span>
        )}
        {correct !== undefined && (
          <span className={styles.ray} style={{ transform: `rotate(${correct - 90}deg)` }}>
            <span className={styles.correct} />
          </span>
        )}
      </div>
    </div>
  );
}
