import { useEffect, useMemo, useRef, useState } from "react";
import { Engine } from "../engine/engine";
import { probeGPU } from "../engine/gpu";

/** Clean full-window output for the projector / LED wall. Controlled from the main window. */
export function OutputView() {
  const engine = useMemo(() => new Engine(), []);
  const gpu = useMemo(() => probeGPU(), []);
  const ref = useRef<HTMLCanvasElement>(null);
  const [kind, setKind] = useState<"gpu" | "cpu">(gpu.available && !gpu.software ? "gpu" : "cpu");
  const [linked, setLinked] = useState(false);

  useEffect(() => {
    document.title = "PromptVJ — Projector output";
    return engine.initOutput();
  }, [engine]);

  useEffect(() => {
    engine.onRendererFail = () => setKind("cpu");
    const c = ref.current;
    if (!c) return;
    try {
      engine.attach(c, kind);
    } catch {
      if (kind === "gpu") setKind("cpu");
    }
    return () => engine.detach();
  }, [engine, kind]);

  useEffect(() => {
    const id = window.setInterval(() => setLinked(engine.version > 0), 700);
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "f") {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen();
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("keydown", key);
    };
  }, [engine]);

  return (
    <div
      className="fixed inset-0 bg-black"
      onDoubleClick={() =>
        document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
      }
    >
      <canvas key={kind} ref={ref} className="block h-full w-full" />
      <div className="hint-fade pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-5 py-2 text-sm text-white/85 backdrop-blur">
        {linked ? "Linked ✓ — " : "Waiting for control window… "}double-click or press F for fullscreen
      </div>
    </div>
  );
}
