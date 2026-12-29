import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { TARGET_PEG } from "./hanoiRules";
import styles from "./HanoiPlanning.module.css";

interface HanoiBoardProps {
  pegs: number[][];
  selected: number | null;
  enabled: boolean;
  onSelect: (peg: number, input: string, disk?: number) => void;
}

function getDiskFace(board: HTMLDivElement | null, size: number) {
  return board?.querySelector<HTMLElement>(`[data-disk="${size}"] [data-hanoi-disk-face]`);
}

function HanoiDisk({ size, floating = false, preview = false }: {
  size: number;
  floating?: boolean;
  preview?: boolean;
}) {
  return (
    <span
      className={styles.disk}
      data-size={size}
      data-disk={size}
      data-floating={floating}
      data-preview={preview}
    >
      <span className={styles.diskFace} data-hanoi-disk-face>
        <Image
          src={size === 1 ? "/test/hanoi-shine-small.svg" : "/test/hanoi-shine.svg"}
          alt=""
          width={14}
          height={14}
          draggable={false}
        />
      </span>
    </span>
  );
}

export default function HanoiBoard({ pegs, selected, enabled, onSelect }: HanoiBoardProps) {
  const t = useTranslations("test.strategy.hanoi");
  const board = useRef<HTMLDivElement>(null);
  const previousDisk = useRef<{ size: number; left: number; top: number } | null>(null);
  const [hoveredPeg, setHoveredPeg] = useState<number | null>(null);
  const held = selected === null ? undefined : pegs[selected].at(-1);
  const previewPeg = held !== undefined && hoveredPeg !== selected ? hoveredPeg : null;

  useLayoutEffect(() => {
    const previous = previousDisk.current;
    previousDisk.current = null;
    if (!previous) return;
    const face = getDiskFace(board.current, previous.size);
    const bounds = face?.parentElement?.getBoundingClientRect();
    if (!face || !bounds) return;
    const x = previous.left - bounds.left;
    const y = previous.top - bounds.top;
    if (Math.abs(x) < 1 && Math.abs(y) < 1) return;

    // Animate just the artwork so the destination remains immediately clickable.
    face.getAnimations().forEach((animation) => animation.cancel());
    face.animate(
      [{ transform: `translate(${x}px, ${y}px)` }, { transform: "translate(0, 0)" }],
      { duration: Math.abs(x) > 1 ? 180 : 140, easing: "cubic-bezier(0.2, 0.75, 0.25, 1)" },
    );
  });

  function captureDisk(size: number | undefined) {
    if (size === undefined || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const face = getDiskFace(board.current, size);
    if (!face || typeof face.animate !== "function") return;
    const { left, top } = face.getBoundingClientRect();
    previousDisk.current = { size, left, top };
  }

  function preview(peg: number | null) {
    if (peg === hoveredPeg) return;
    captureDisk(held);
    setHoveredPeg(peg);
  }

  function select(event: MouseEvent<HTMLButtonElement>, peg: number) {
    const input = event.detail === 0 ? "keyboard" : (event.nativeEvent as PointerEvent).pointerType || "mouse";
    const disk = (event.target as HTMLElement).closest<HTMLElement>("[data-disk]")?.dataset.disk;
    captureDisk(held ?? pegs[peg].at(-1));
    if (input !== "mouse") setHoveredPeg(null);
    onSelect(peg, input, disk === undefined ? undefined : Number(disk));
  }

  return (
    <div ref={board} className={styles.board} role="group" aria-label={t("board")}>
      {pegs.map((stack, index) => {
        const peg = "ABC"[index];
        const label = t("peg", { peg });
        const isSelected = selected === index;
        return (
          <button
            key={peg}
            type="button"
            className={styles.peg}
            disabled={!enabled}
            aria-label={label}
            aria-description={index === TARGET_PEG ? t("targetCount", { count: stack.length }) : t("diskCount", { count: stack.length })}
            aria-pressed={isSelected}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") preview(index);
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") preview(null);
            }}
            onClick={(event) => select(event, index)}
          >
            <span className={styles.tower} aria-hidden="true">
              <Image
                className={styles.pegArt}
                src={index === TARGET_PEG ? "/test/hanoi-peg-target.svg" : "/test/hanoi-peg.svg"}
                alt=""
                width={80}
                height={146}
                draggable={false}
              />
              <span className={styles.stack}>
                {stack.filter((disk) => !isSelected || disk !== held).map((disk) => (
                  <HanoiDisk key={disk} size={disk} />
                ))}
              </span>
              {isSelected && previewPeg === null && held !== undefined && <HanoiDisk size={held} floating />}
              {previewPeg === index && held !== undefined && <HanoiDisk size={held} floating preview />}
            </span>
            <span aria-hidden="true">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
