import styles from "./SpatialConstruction.module.css";

type Face = "white" | "blue" | "green" | "circle" | "square";

const colors: Record<Face, string> = {
  white: "#fff", blue: "#3487d9", green: "#a3d571", circle: "#3487d9", square: "#a3d571",
};

const nets: Face[][] = [
  ["blue", "blue", "green", "green"],
  ["white", "blue", "white", "white"],
  ["white", "circle", "square", "white"],
];

export function CubeNet({ practice = 0 }: { practice?: number }) {
  return (
    <div className={styles.net} aria-hidden="true">
      <span className={styles.top} />
      {nets[practice].map((face, index) => (
        <span key={index} style={{ backgroundColor: colors[face] }} data-symbol={face} />
      ))}
      <span className={styles.bottom} />
    </div>
  );
}

export function FoldingCube() {
  return (
    <div className={styles.scene} aria-hidden="true">
      <div className={styles.center}>
        <div className={styles.tilt}>
          <div className={styles.spin}>
            <div className={styles.front}>
              <div className={styles.right}><div className={styles.back} /></div>
              <div className={styles.left} />
              <div className={styles.lid} />
              <div className={styles.base} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Each view lists the top, left and right faces in that order.
const views: Face[][][] = [
  [],
  [
    ["white", "green", "white"], ["blue", "white", "blue"],
    ["white", "blue", "white"], ["green", "blue", "white"],
  ],
  [
    ["white", "circle", "square"], ["square", "circle", "square"],
    ["circle", "white", "circle"], ["green", "circle", "white"],
  ],
];

export function PracticeCube({ practice, option }: { practice: number; option: number }) {
  const [top, left, right] = views[practice][option];
  return (
    <svg viewBox="0 0 57 61" width="57" height="61" aria-hidden="true">
      <g stroke="#333" strokeLinejoin="round">
        <path d="M28.5 1 56.5 16 28.5 31 .5 16Z" fill={colors[top]} />
        <path d="M.5 16 28.5 31V60L.5 45Z" fill={colors[left]} />
        <path d="M56.5 16 28.5 31V60L56.5 45Z" fill={colors[right]} />
      </g>
      {left === "circle" && <circle cx="14.5" cy="38" r="7" fill="white" stroke="#333" />}
      {right === "square" && <path d="M36 34 49 27V42L36 49Z" fill="white" stroke="#333" />}
      {right === "circle" && <circle cx="42.5" cy="38" r="7" fill="white" stroke="#333" />}
      {top === "square" && <path d="M28.5 9 41.5 16 28.5 23 15.5 16Z" fill="white" stroke="#333" />}
      {top === "circle" && <ellipse cx="28.5" cy="16" rx="9" ry="5.5" fill="white" stroke="#333" />}
    </svg>
  );
}
