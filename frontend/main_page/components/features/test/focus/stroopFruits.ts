import { useEffect, useState } from "react";
import { options } from "./stroopMetrics";

type Fruit = (typeof options)[1][number];
const fruits = options[1];
const decoded = new Map<string, HTMLImageElement>();
const pending = new Map<Fruit, Promise<void>>();

function loadFruit(fruit: Fruit) {
  if (decoded.has(fruit)) return;
  const existing = pending.get(fruit);
  if (existing) return existing;

  const image = new Image(256, 256);
  image.src = `/test/stroop/${fruit}-512.webp`;
  const request = image.decode()
    .then(() => { decoded.set(fruit, image); })
    .finally(() => { pending.delete(fruit); });
  pending.set(fruit, request);
  return request;
}

// Share in-flight requests across entry points. A retry only loads missing fruit.
export async function preloadStroopFruits() {
  await Promise.allSettled(fruits.map(loadFruit));
  return decoded.size === fruits.length;
}

export function useStroopFruits(enabled: boolean) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState(() => decoded.size === fruits.length ? "ready" : "loading");
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    preloadStroopFruits().then(ready => {
      if (active) setState(ready ? "ready" : "failed");
    });
    return () => { active = false; };
  }, [enabled, attempt]);

  return {
    ready: !enabled || state === "ready",
    failed: state === "failed",
    retry() {
      setState("loading");
      setAttempt(value => value + 1);
    },
  };
}

// Mount the decoded element itself so switching trials never assigns a new src.
export function showStroopFruit(container: HTMLSpanElement, fruit: string, label: string) {
  const image = decoded.get(fruit);
  if (!image) return;
  image.alt = label;
  container.replaceChildren(image);
}
