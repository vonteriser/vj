import { useEffect, useState, useSyncExternalStore } from "react";
import type { Engine } from "./engine/engine";
import { DEFAULT_PADS, Look, Preset, cloneLook } from "./engine/params";

/** re-render whenever the engine's control state changes */
export function useEngine(engine: Engine) {
  return useSyncExternalStore(engine.subscribe, engine.getVersion);
}

/** poll fast-changing engine stats (fps, audio levels) at ~12Hz */
export function useLive(engine: Engine, ms = 80) {
  const [, setN] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setN((n) => n + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return engine.live;
}

const KEY = "promptvj.pads.v1";

export function loadPads(): Preset[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const arr = JSON.parse(raw) as Preset[];
      if (Array.isArray(arr) && arr.length === 8) return arr;
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_PADS.map((p) => ({ name: p.name, look: cloneLook(p.look) }));
}

export function savePads(p: Preset[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export function lookName(l: Look, name: string) {
  return `${name}${l.text ? " · " + l.text : ""}`;
}
