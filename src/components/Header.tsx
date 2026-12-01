import { useRef, useState } from "react";
import type { Engine } from "../engine/engine";
import type { GPUProbe } from "../engine/gpu";
import { useEngine, useLive } from "../hooks";

export type Mode = "auto" | "gpu" | "cpu";

interface Props {
  engine: Engine;
  mode: Mode;
  setMode: (m: Mode) => void;
  kind: "gpu" | "cpu";
  gpu: GPUProbe;
  toast: (m: string) => void;
  openGuide: () => void;
}

function Meter({ engine }: { engine: Engine }) {
  const l = useLive(engine, 60);
  const bar = (v: number, c: string) => (
    <div className="flex h-6 w-1.5 items-end overflow-hidden rounded-full bg-white/10">
      <div className={"w-full rounded-full " + c} style={{ height: `${Math.min(100, v * 100)}%` }} />
    </div>
  );
  return (
    <div className="flex items-end gap-1">
      {bar(l.bass, "bg-fuchsia-400")}
      {bar(l.mid, "bg-violet-400")}
      {bar(l.high, "bg-cyan-300")}
      <div
        className="mb-0.5 ml-1 h-2.5 w-2.5 rounded-full bg-white"
        style={{ opacity: 0.15 + Math.min(1, l.kick) * 0.85, transform: `scale(${0.8 + l.kick * 0.5})` }}
      />
    </div>
  );
}

export function Header({ engine, mode, setMode, kind, gpu, toast, openGuide }: Props) {
  useEngine(engine);
  const [menu, setMenu] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const a = engine.audio;

  const run = async (fn: () => Promise<void>, ok: string) => {
    try {
      await fn();
      toast(ok);
    } catch {
      toast(a.error || "Could not start audio.");
    }
    engine.touch();
    setMenu(false);
  };

  const modes: { id: Mode; label: string; sub: string }[] = [
    { id: "auto", label: "Auto", sub: "best available" },
    { id: "gpu", label: "GPU", sub: gpu.available ? "WebGL shaders" : "not available" },
    { id: "cpu", label: "CPU", sub: "software" },
  ];

  return (
    <header className="relative z-30 flex flex-wrap items-center gap-3 border-b border-white/10 bg-black/40 px-4 py-2.5 backdrop-blur">
      <div className="flex items-center gap-2.5">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-fuchsia-500 via-violet-500 to-cyan-400 text-lg font-black shadow-lg shadow-fuchsia-500/30">
          ◉
        </div>
        <div className="leading-tight">
          <div className="text-[15px] font-extrabold tracking-tight">
            Prompt<span className="bg-gradient-to-r from-fuchsia-400 to-cyan-300 bg-clip-text text-transparent">VJ</span>
          </div>
          <div className="text-[10px] text-white/40">local visuals from one prompt</div>
        </div>
      </div>

      {/* renderer */}
      <div className="ml-2 flex items-center gap-2">
        <div className="flex overflow-hidden rounded-lg border border-white/10 bg-white/5 text-[11px] font-bold">
          {modes.map((m) => (
            <button
              key={m.id}
              title={m.sub}
              disabled={m.id === "gpu" && !gpu.available}
              onClick={() => setMode(m.id)}
              className={
                "px-3 py-1.5 transition disabled:cursor-not-allowed disabled:opacity-30 " +
                (mode === m.id ? "bg-fuchsia-500 text-white" : "text-white/60 hover:bg-white/10")
              }
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="hidden max-w-[260px] truncate text-[11px] text-white/45 xl:block" title={gpu.renderer}>
          {kind === "gpu"
            ? `Rendering on GPU · ${gpu.renderer.replace(/ANGLE \(|\)/g, "").slice(0, 46)}`
            : `Rendering on CPU · ${navigator.hardwareConcurrency || "?"} threads${gpu.available && gpu.software ? " (no hardware GPU found)" : ""}`}
        </div>
      </div>

      <div className="ml-auto flex flex-wrap items-center gap-2">
        {/* audio */}
        <div className="relative">
          <button
            onClick={() => setMenu((v) => !v)}
            className={
              "flex items-center gap-2.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition " +
              (a.active ? "border-emerald-400/50 bg-emerald-500/10" : "border-white/10 bg-white/5 hover:bg-white/10")
            }
          >
            <span>{a.active ? "🎧" : "🔇"}</span>
            <span className="max-w-[120px] truncate">{a.active ? a.label : "Audio: simulated beat"}</span>
            <Meter engine={engine} />
          </button>
          {menu && (
            <div className="absolute right-0 top-full z-50 mt-2 w-72 space-y-1 rounded-xl border border-white/10 bg-[#101018] p-2 shadow-2xl">
              <div className="px-2 pb-1 pt-1 text-[11px] text-white/45">
                Make visuals react to sound. Audio never leaves this computer.
              </div>
              <button
                onClick={() => run(() => a.startMic(), "Listening to microphone / line-in")}
                className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-white/10"
              >
                🎤 <b>Microphone / line-in</b>
                <div className="text-[10px] text-white/45">Room sound or DJ mixer input</div>
              </button>
              <button
                onClick={() => run(() => a.startSystem(), "Capturing system / tab audio")}
                className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-white/10"
              >
                🖥️ <b>System / tab audio</b>
                <div className="text-[10px] text-white/45">Chrome/Edge: pick a tab & tick “share audio”</div>
              </button>
              <button
                onClick={() => fileRef.current?.click()}
                className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-white/10"
              >
                🎵 <b>Play an audio file</b>
                <div className="text-[10px] text-white/45">MP3 / WAV / OGG — plays through your speakers</div>
              </button>
              {a.active && (
                <button
                  onClick={() => {
                    a.stop();
                    engine.touch();
                    setMenu(false);
                    toast("Audio off — using simulated beat from BPM");
                  }}
                  className="block w-full rounded-lg px-3 py-2 text-left text-xs text-red-300 hover:bg-red-500/10"
                >
                  ⏹ Stop audio (use BPM clock)
                </button>
              )}
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void run(() => a.startFile(f), `Playing ${f.name}`);
            }}
          />
        </div>
        {a.source === "file" && (
          <button
            onClick={() => {
              a.togglePlay();
              engine.touch();
            }}
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs hover:bg-white/10"
          >
            {a.playing ? "⏸" : "▶"}
          </button>
        )}

        <button
          onClick={() => {
            const ok = engine.openOutput();
            toast(
              ok
                ? "Projector window opened — drag it to the big screen, then double-click it (or press F)."
                : "Pop-up blocked. Allow pop-ups for this page and try again."
            );
          }}
          className="rounded-lg border border-sky-400/40 bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/20"
        >
          📽 Projector window
        </button>
        <button
          onClick={() => {
            try {
              if (engine.recording) engine.stopRecording();
              else {
                engine.startRecording();
                toast("Recording started — click Stop & save when finished.");
              }
            } catch (error) {
              toast(error instanceof Error ? error.message : "Could not start recording.");
            }
          }}
          className={
            "rounded-lg border px-3 py-1.5 text-xs font-bold " +
            (engine.recording
              ? "border-red-400 bg-red-500/30 text-red-100"
              : "border-white/10 bg-white/5 hover:bg-white/10")
          }
        >
          {engine.recording ? "⏹ Stop & save" : "⏺ Record"}
        </button>
        <button
          onClick={async () => {
            try {
              await engine.snapshot();
              toast("Screenshot saved as a PNG.");
            } catch (error) {
              toast(error instanceof Error ? error.message : "Could not save screenshot.");
            }
          }}
          className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold hover:bg-white/10"
          title="Save a PNG of the current frame"
        >
          📸
        </button>
        <button
          onClick={openGuide}
          className="rounded-lg bg-gradient-to-r from-fuchsia-500 to-violet-500 px-3 py-1.5 text-xs font-bold hover:brightness-110"
        >
          ❓ Guide
        </button>
      </div>
    </header>
  );
}
