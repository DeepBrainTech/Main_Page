import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import { connects, shortestCost, type Graph, type RouteResult } from "./routeRules";
import styles from "./RoutePlanning.module.css";

// Figma exports the house as separate layers. Positions are relative to the icon.
const houseLayers = [
  ["base", 6.48, 89.15, 76.66, 31.38 / 4.03],
  ["step", 12.71, 47.89, 64.20, 26.29 / 4.66],
  ["door", 12.71, 35.29, 64.20, 26.29 / 4.66],
  ["window", 60.63, 11.21, 19.68, 8.06 / 12.72],
  ["window2", 0, 0, 89.53, 36.64 / 20.22],
  ["chimney", 37.29, 65.63, 15.03, 6.15 / 10.92],
  ["cap", 47.43, 80.51, 2.57, 1],
  ["roof", 4.90, 71.97, 26.99, 11.03 / 8.48],
  ["roof2", 58.80, 71.97, 27.49, 11.24 / 8.48],
  ["detail", 0, 59.10, 4.65, 1],
  ["detail2", 88.62, 11.76, 3.57, 1],
  ["detail3", 89.12, 61.67, 10.88, 1],
] as const;

function House() {
  return (
    <span className={styles.house}>
      {houseLayers.map(([name, left, top, width, aspectRatio]) => (
        <span key={name} style={{
          left: left + "%", top: top + "%", width: width + "%", aspectRatio,
          backgroundImage: "url(/test/route/" + name + ".svg)",
        }} />
      ))}
    </span>
  );
}

export default function RouteGraph({ graph, practice, onFinish, onInterrupted }: {
  graph: Graph;
  practice: boolean;
  onFinish: (result: RouteResult) => void;
  onInterrupted: () => void;
}) {
  const t = useTranslations("test.strategy.route");
  const [optimal] = useState(() => shortestCost(graph));
  const [path, setPath] = useState(["S"]);
  const [cost, setCost] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const [result, setResult] = useState<RouteResult | null>(null);
  const onset = useRef(0);
  const planning = useRef<number | null>(null);
  const invalidMoves = useRef(0);
  const input = useRef<string | null>(null);
  const goal = useRef<HTMLButtonElement>(null);
  const current = path[path.length - 1];

  useLayoutEffect(() => {
    onset.current = performance.now();
  }, []);

  useLayoutEffect(() => {
    if (!result) return;
    // The clock stops at arrival. Wait only for the house and its glow.
    const animations = goal.current?.getAnimations({ subtree: true }) ?? [];
    if (!animations.length) {
      onFinish(result);
      return;
    }
    let active = true;
    Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (active) onFinish(result);
    });
    return () => { active = false; };
  }, [result, onFinish]);

  function select(id: string, event: MouseEvent<HTMLButtonElement>) {
    if (result || id === current) return;
    const edge = graph.edges.find(edge => connects(edge, current, id));
    if (!edge) {
      invalidMoves.current++;
      setInvalid(true);
      return;
    }
    const method = event.detail === 0 ? "keyboard" : (event.nativeEvent as PointerEvent).pointerType || "mouse";
    if (!practice && input.current && input.current !== method) {
      onInterrupted();
      return;
    }
    input.current = method;
    const elapsed = performance.now() - onset.current;
    planning.current ??= elapsed;
    setInvalid(false);
    setPath([...path, id]);
    const actual = cost + edge[2];
    setCost(actual);
    if (id === "G") {
      setResult({ optimal, actual, planning: planning.current, total: elapsed, invalid: invalidMoves.current });
    }
  }

  return (
    <>
      <div className={styles.graph}>
        <svg viewBox="0 0 360 240" width="100%" aria-hidden="true">
          {graph.edges.map(edge => {
            const [from, to, weight] = edge;
            const [x1, y1] = graph.nodes[from];
            const [x2, y2] = graph.nodes[to];
            const selected = path.some((id, i) => i > 0 && connects(edge, id, path[i - 1]));
            const x = (x1 + x2) / 2;
            const y = (y1 + y2) / 2;
            return (
              <g key={from + to}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={selected ? "#ffb423" : "#b0b0b0"} strokeWidth={selected ? 4 : 2} />
                <circle cx={x} cy={y} r="10" fill="white" />
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize="15" fontWeight="500" fill="#333">
                  {weight}
                </text>
              </g>
            );
          })}
        </svg>
        {Object.entries(graph.nodes).map(([id, [x, y]]) => (
          <button key={id} type="button" ref={id === "G" ? goal : undefined}
            style={{ left: x / 3.6 + "%", top: y / 2.4 + "%" }}
            aria-label={id === "S" ? t("start") : id === "G" ? t("goal") : id}
            disabled={result !== null} aria-pressed={path.includes(id)} data-endpoint={id === "S" || id === "G"}
            onClick={event => select(id, event)}>
            {id === "S" ? <span className={styles.monster} /> : id === "G" ? <House /> : id}
          </button>
        ))}
      </div>
      <p className="text-center font-medium" aria-live="polite">{t("cost", { value: cost })}</p>
      {invalid && <p role="status" className="text-center text-sm">{t("adjacent")}</p>}
    </>
  );
}
