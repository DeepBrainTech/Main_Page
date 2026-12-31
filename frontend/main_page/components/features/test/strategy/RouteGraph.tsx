import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import { connects, shortestCost, type Edge, type Graph, type RouteResult } from "./routeRules";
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
  const [path, setPath] = useState<{ id: string; edge?: Edge; cost: number }[]>([{ id: "S", cost: 0 }]);
  const [invalid, setInvalid] = useState(false);
  const [result, setResult] = useState<RouteResult | null>(null);
  const onset = useRef(0);
  const planning = useRef<number | null>(null);
  const invalidMoves = useRef(0);
  const input = useRef<string | null>(null);
  const nodes = useRef<Record<string, HTMLButtonElement | null>>({});
  const { id: current, cost } = path[path.length - 1];
  const visited = (id: string) => path.some(step => step.id === id);
  const nodeLabel = (id: string) => id === "S" ? t("start") : id === "G" ? t("goal") : id;

  function removeSegment(index: number) {
    if (result || index < 1) return;
    setPath(path.slice(0, index));
    setInvalid(false);
    nodes.current[path[index - 1].id]?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    onset.current = performance.now();
  }, []);

  useLayoutEffect(() => {
    if (!result) return;
    // The clock stops at arrival. Wait only for the house and its glow.
    const animations = nodes.current.G?.getAnimations({ subtree: true }) ?? [];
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
    if (result || visited(id)) return;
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
    const actual = cost + edge[2];
    setPath([...path, { id, edge, cost: actual }]);
    if (id === "G") {
      setResult({ optimal, actual, planning: planning.current, total: elapsed, invalid: invalidMoves.current });
    }
  }

  return (
    <>
      <div className={styles.graph}>
        <svg viewBox="0 0 360 240" width="100%" role="group" aria-label={t("graphTitle")}>
          {graph.edges.map(edge => {
            const [from, to, weight] = edge;
            const [x1, y1] = graph.nodes[from];
            const [x2, y2] = graph.nodes[to];
            const index = path.findIndex(step => step.edge === edge);
            const selected = index > 0;
            const editable = selected && !result;
            const x = (x1 + x2) / 2;
            const y = (y1 + y2) / 2;
            return (
              <g key={from + to} className={editable ? styles.segment : undefined}
                role={editable ? "button" : undefined} tabIndex={editable ? 0 : undefined}
                aria-hidden={!editable}
                aria-label={editable ? t("removeSegment", {
                  from: nodeLabel(path[index - 1].id), to: nodeLabel(path[index].id), cost: weight,
                }) : undefined}
                onClick={editable ? () => removeSegment(index) : undefined}
                onKeyDown={editable ? event => {
                  if (event.key === " ") event.preventDefault();
                  if (event.key === "Enter") removeSegment(index);
                } : undefined}
                onKeyUp={editable ? event => {
                  if (event.key === " ") removeSegment(index);
                } : undefined}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={selected ? "#ffb423" : "#b0b0b0"} strokeWidth={selected ? 4 : 2} />
                {editable && <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent"
                  strokeWidth={32} vectorEffect="non-scaling-stroke" />}
                <circle cx={x} cy={y} r="10" fill="white" />
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize="15" fontWeight="500" fill="#333">
                  {weight}
                </text>
              </g>
            );
          })}
        </svg>
        {Object.entries(graph.nodes).map(([id, [x, y]]) => (
          <button key={id} type="button" ref={node => { nodes.current[id] = node; }}
            style={{ left: x / 3.6 + "%", top: y / 2.4 + "%" }}
            aria-label={nodeLabel(id)}
            disabled={result !== null} aria-pressed={visited(id)} data-endpoint={id === "S" || id === "G"}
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
