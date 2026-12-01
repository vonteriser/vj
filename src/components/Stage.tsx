import { RefObject, useEffect, useRef, useState } from "react";
import type { Engine } from "../engine/engine";
import { gradientCss, sceneInfo } from "../engine/params";
import { useEngine, useLive } from "../hooks";

interface Props {
  engine: Engine;
  kind: "gpu" | "cpu";
  wrapRef: RefObject<HTMLDivElement | null>;
  onFail: (reason: string) => void;
  gpuName: string;
}

export function Stage({ engine, kind, wrapRef, onFail, gpuName }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [fs, setFs] = useState(false);
  const [active, setActive] = useState(true);
  const timer = useRef(0);
  useEngine(engine);
  const live = useLive(engine, 250);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    try {
      engine.attach(c, kind);
    } catch (e) {
      onFail(String(e));
    }
    return () => engine.detach();
  }, [engine, kind, onFail]);

  useEffect(() => {
    const h = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  const wake = () => {
    setActive(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setActive(false), 2200);
  };

  const L = engine.target;
  const info = sceneInfo(L.scene);

  return (
    <div
      ref={wrapRef}
      onMouseMove={wake}
      onDoubleClick={() => (document.fullscreenElement ? document.exitFullscreen() : wrapRef.current?.requestFullscreen())}
      className={
        "relative overflow-hidden bg-black " +
        (fs ? "h-screen w-screen " : "aspect-video w-full rounded-2xl ring-1 ring-white/10 shadow-[0_0_60px_-10px_rgba(217,70,239,0.35)] ") +
        (fs && !active ? "cursor-none" : "")
      }
    >
      <canvas key={kind} ref={ref} className="block h-full w-full" />

      {!fs && (
        <>
          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2 text-[11px] font-medium">
            <span
              className={
                "rounded-full px-2.5 py-1 backdrop-blur " +
                (kind === "gpu" ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300")
              }
              title={kind === "gpu" ? gpuName : "Rendering on the CPU"}
            >
              {kind === "gpu" ? "⚡ GPU" : "🧠 CPU"}
            </span>
            <span className="rounded-full bg-black/50 px-2.5 py-1 text-white/80 backdrop-blur">{live.fps} fps</span>
            {engine.recording && (
              <span className="flex items-center gap-1.5 rounded-full bg-red-500/30 px-2.5 py-1 text-red-200 backdrop-blur">
                <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> REC
              </span>
            )}
            {engine.outputsAlive > 0 && (
              <span className="rounded-full bg-sky-500/25 px-2.5 py-1 text-sky-200 backdrop-blur">📽 Projector linked</span>
            )}
            {engine.blackout && <span className="rounded-full bg-black/80 px-2.5 py-1 text-white/90">BLACKOUT</span>}
          </div>

          <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-xl bg-black/45 px-3 py-2 backdrop-blur">
            <span className="text-lg leading-none">{info.emoji}</span>
            <div>
              <div className="text-xs font-semibold leading-tight">{info.name}</div>
              <div className="mt-1 h-1.5 w-24 rounded-full" style={{ background: gradientCss(L.colors) }} />
            </div>
          </div>

          <button
            onClick={() => wrapRef.current?.requestFullscreen()}
            className="absolute bottom-3 right-3 rounded-xl bg-white/90 px-4 py-2 text-xs font-bold text-black shadow-lg transition hover:scale-105 hover:bg-white"
          >
            ⛶ Go Live (F)
          </button>
        </>
      )}

      {fs && active && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-4 py-1.5 text-xs text-white/80 backdrop-blur">
          Esc to exit · Space = flash · B = blackout · 1–8 = pads · R = random
        </div>
      )}
    </div>
  );
}
