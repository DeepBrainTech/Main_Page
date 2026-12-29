import Image from "next/image";
import { useEffect, useRef } from "react";
import styles from "./MentalRotation.module.css";

const path = "/test/mental-rotation";
const faces = [
  ["Top", 28.52, 44.58, 57, 19],
  ["Front", 28.15, 56.86, 37, 46],
  ["Top1", 65.54, 51.09, 58, 21],
  ["Front1", 65.15, 63.44, 39, 48],
  ["Top2", 104.14, 58.31, 59, 21],
  ["Right", 143.87, 65.24, 20, 53],
  ["Top3", 83.33, 72.62, 61, 22],
  ["Right1", 122.53, 79.49, 22, 55],
  ["Top4", 59.56, 87.21, 63, 24],
  ["Right2", 100.07, 94.82, 22, 57],
  ["Front2", 59.19, 103.02, 41, 49],
  ["Top5", 27.42, 6.52, 58, 19],
  ["Right3", 63.72, 13.01, 23, 50],
  ["Front3", 26.75, 18.04, 38, 45],
] as const;

// Local coordinates in the six-cube assembly from the tutorial.
const cubes = [
  [53.17, 123.27, -29.9, "Front4", "Back", null, "Left", null, "Bottom"],
  [99.17, 123.27, -29.9, "Front5", "Back1", null, null, "Top6", "Bottom1"],
  [145.17, 123.27, -29.9, null, "Back2", "Right4", null, "Top7", "Bottom2"],
  [145.17, 123.27, 16.1, null, null, "Right5", "Left1", "Top8", "Bottom3"],
  [145.17, 123.27, 62.1, "Front6", null, "Right6", "Left2", "Top9", "Bottom4"],
  [53.17, 77.27, -29.9, "Front7", "Back3", "Right7", "Left3", "Top10", null],
] as const;

const directions = [
  "rotateY(0deg)", "rotateY(180deg)", "rotateY(90deg)",
  "rotateY(-90deg)", "rotateX(90deg)", "rotateX(-90deg)",
];

const rotations = [
  [-24, -31, 0],
  [-12.981, -0.846, 4.942],
  [-0.213, 28.142, 10.971],
  [15.784, 54.978, 17.93],
  [36, 79, 24],
  [60.784, 99.978, 26.416],
  [89.787, 118.142, 22.971],
  [122.019, 134.154, 13.427],
  [156, 149, 0],
  [189.98, 163.846, -13.427],
  [222.213, 179.858, -22.971],
  [251.216, 198.022, -26.416],
  [276, 219, -24],
  [296.216, 243.022, -17.93],
  [312.213, 269.858, -10.971],
  [324.981, 298.846, -4.942],
  [336, 329, 0],
];

export function WoodenTarget({ intro }: { intro: boolean }) {
  return (
    <div className={styles.woodenTarget} aria-hidden="true">
      <Image width={180} height={127} alt="" src={`${path}/shadow-${intro ? "2810" : "3872"}.svg`} style={{ left: 21.27, top: 65.01 }} />
      {faces.map(([name, left, top, width, height]) => (
        <Image key={name} width={width} height={height} alt="" src={`${path}/${name}.svg`} style={{ left, top }} />
      ))}
    </div>
  );
}

export function WoodenRotation() {
  const assembly = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = assembly.current?.animate(
      rotations.map(([x, y, z]) => ({ transform: `rotateX(${x}deg) rotateY(${y}deg) rotateZ(${z}deg)` })),
      { duration: 16000, iterations: Infinity, easing: "linear" },
    );
    return () => animation?.cancel();
  }, []);

  return (
    <div className={styles.scene} aria-hidden="true">
      <div ref={assembly} className={styles.assembly}>
        {cubes.map(([left, top, depth, ...textures], index) => (
          <div key={index} className={styles.cube} style={{ left, top, transform: `translateZ(${depth}px)` }}>
            {textures.map((texture, side) => (
              <div key={side} className={styles.face}
                style={{ transform: `${directions[side]} translateZ(22.83px)` }}>
                {texture && <Image width={46} height={46} alt="" src={`${path}/${texture}.svg`} />}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
