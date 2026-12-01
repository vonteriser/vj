import { useRef, useState } from "react";
import type { Engine } from "../engine/engine";
import { LIMITS, Look, NumericKey, PALETTES, SCENES, gradientCss, hexToRgb, rgbToHex } from "../engine/params";
import { useEngine } from "../hooks";

function Slider({
  label,
  value,
  min,
  max,
  step = 0.01,
  onChange,
  fmt,
  fill,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  fmt?: (v: number) => string;
  fill?: string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="block">
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="font-medium text-white/70">{label}</span>
        <span className="tabular-nums text-white/40">{fmt ? fmt(value) : value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        className="vj"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ ["--pct" as string]: `${pct}%`, ["--fill" as string]: fill ?? "#d946ef" }}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </label>
  );
}

const pct = (v: number) => Math.round(v * 100) + "%";

export function Controls({ engine }: { engine: Engine }) {
  useEngine(engine);
  const L = engine.target;
  const taps = useRef<number[]>([]);
  const [textDraft, setTextDraft] = useState<string | null>(null);

  const set = (k: NumericKey) => (v: number) => engine.patch({ [k]: v } as Partial<Look>);

  const tap = () => {
    const now = performance.now();
    const t = taps.current;
    if (t.length && now - t[t.length - 1] > 2000) t.length = 0;
    t.push(now);
    if (t.length > 8) t.shift();
    if (t.length >= 3) {
      const iv: number[] = [];
      for (let i = 1; i < t.length; i++) iv.push(t[i] - t[i - 1]);
      const avg = iv.reduce((a, b) => a + b, 0) / iv.length;
      engine.setBpm(60000 / avg);
    }
  };

  const sliders: { k: NumericKey; label: string; fmt?: (v: number) => string; fill?: string }[] = [
    { k: "speed", label: "Speed", fmt: (v) => v.toFixed(2) + "×" },
    { k: "intensity", label: "Brightness", fmt: pct },
    { k: "scale", label: "Zoom / Detail", fmt: (v) => v.toFixed(2) },
    { k: "react", label: "Beat reactivity", fmt: pct, fill: "#22d3ee" },
    { k: "bloom", label: "Glow", fmt: pct, fill: "#22d3ee" },
    { k: "warp", label: "Warp / Swirl", fmt: pct },
    { k: "glitch", label: "Glitch", fmt: pct, fill: "#f43f5e" },
    { k: "rgb", label: "Chromatic split", fmt: pct, fill: "#f43f5e" },
    { k: "pixel", label: "Pixelate", fmt: pct },
    { k: "strobe", label: "Strobe on beat", fmt: pct, fill: "#fbbf24" },
  ];

  return (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.035] p-4">
      {/* scenes */}
      <div>
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/45">Scene</div>
        <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-5 xl:grid-cols-10">
          {SCENES.map((s) => (
            <button
              key={s.id}
              onClick={() => engine.patch({ scene: s.id })}
              title={s.name}
              className={
                "rounded-xl border px-1 py-2 text-center transition " +
                (L.scene === s.id
                  ? "border-fuchsia-400 bg-fuchsia-500/20 text-white"
                  : "border-white/10 bg-white/5 text-white/70 hover:border-white/30")
              }
            >
              <div className="text-lg leading-none">{s.emoji}</div>
              <div className="mt-1 truncate text-[10px] font-medium">{s.name.split(" ")[1] ?? s.name}</div>
            </button>
          ))}
        </div>
      </div>

      {/* colors */}
      <div>
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/45">Colors</div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-2">
            {L.colors.map((c, i) => (
              <input
                key={i}
                type="color"
                className="swatch h-9 w-9"
                value={rgbToHex(c)}
                onChange={(e) => engine.setColor(i, hexToRgb(e.target.value))}
              />
            ))}
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
            {Object.entries(PALETTES).map(([name, cols]) => (
              <button
                key={name}
                title={name}
                onClick={() => engine.patch({ colors: cols.map((c) => [...c] as [number, number, number]) })}
                className="h-6 w-10 rounded-md ring-1 ring-white/20 transition hover:scale-110"
                style={{ background: gradientCss(cols) }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* sliders */}
      <div className="grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
        {sliders.map((s) => (
          <Slider
            key={s.k}
            label={s.label}
            value={L[s.k]}
            min={LIMITS[s.k][0]}
            max={LIMITS[s.k][1]}
            fmt={s.fmt}
            fill={s.fill}
            onChange={set(s.k)}
          />
        ))}
        <Slider
          label="Kaleidoscope segments"
          value={L.symmetry}
          min={0}
          max={16}
          step={1}
          fmt={(v) => (v < 2 ? "off" : String(v))}
          onChange={(v) => engine.patch({ symmetry: v })}
        />
        <Slider
          label="Render quality"
          value={engine.quality}
          min={0.25}
          max={1}
          step={0.05}
          fmt={pct}
          fill="#34d399"
          onChange={(v) => engine.setQuality(v)}
        />
      </div>

      {/* tempo + title + show buttons */}
      <div className="grid gap-4 border-t border-white/10 pt-4 md:grid-cols-2">
        <div>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/45">Tempo</div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => engine.setBpm(engine.bpm - 1)}
              className="h-9 w-9 rounded-lg bg-white/10 text-lg font-bold hover:bg-white/20"
            >
              −
            </button>
            <div className="min-w-[78px] rounded-lg bg-black/40 py-1.5 text-center">
              <div className="text-xl font-extrabold tabular-nums leading-none">{engine.bpm}</div>
              <div className="text-[9px] tracking-widest text-white/40">BPM</div>
            </div>
            <button
              onClick={() => engine.setBpm(engine.bpm + 1)}
              className="h-9 w-9 rounded-lg bg-white/10 text-lg font-bold hover:bg-white/20"
            >
              +
            </button>
            <button
              onClick={tap}
              className="h-9 flex-1 rounded-lg bg-gradient-to-r from-fuchsia-500/40 to-cyan-400/40 text-xs font-bold hover:from-fuchsia-500/70 hover:to-cyan-400/70 active:scale-95"
            >
              TAP TEMPO
            </button>
          </div>
          {engine.audio.active && engine.audio.bpmEstimate > 0 && (
            <button
              onClick={() => engine.setBpm(engine.audio.bpmEstimate)}
              className="mt-2 text-[11px] text-cyan-300 hover:underline"
            >
              🎧 Detected ≈ {engine.audio.bpmEstimate} BPM — click to use
            </button>
          )}
        </div>

        <div>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/45">On-screen title</div>
          <div className="flex gap-2">
            <input
              value={textDraft ?? L.text}
              onChange={(e) => {
                setTextDraft(e.target.value);
                engine.patch({ text: e.target.value });
              }}
              onBlur={() => setTextDraft(null)}
              maxLength={60}
              placeholder="ANNUAL DAY 2026"
              className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm outline-none placeholder:text-white/25 focus:border-fuchsia-400/70"
            />
            <button
              onClick={() => {
                setTextDraft(null);
                engine.patch({ text: "" });
              }}
              className="rounded-lg bg-white/10 px-3 text-xs font-semibold hover:bg-white/20"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
        <button
          onClick={() => engine.doFlash()}
          className="rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-black hover:bg-white/85 active:scale-95"
        >
          💥 FLASH <span className="opacity-50">(Space)</span>
        </button>
        <button
          onClick={() => engine.toggleBlackout()}
          className={
            "rounded-xl px-4 py-2 text-xs font-extrabold active:scale-95 " +
            (engine.blackout ? "bg-red-500 text-white" : "bg-white/10 hover:bg-white/20")
          }
        >
          ⬛ BLACKOUT <span className="opacity-50">(B)</span>
        </button>
        <button
          onClick={() => engine.randomize()}
          className="rounded-xl bg-white/10 px-4 py-2 text-xs font-extrabold hover:bg-white/20 active:scale-95"
        >
          🎲 RANDOM <span className="opacity-50">(R)</span>
        </button>
        <div
          className={
            "ml-auto flex items-center gap-2 rounded-xl border px-3 py-1.5 " +
            (engine.autopilot.on ? "border-emerald-400/60 bg-emerald-500/10" : "border-white/10 bg-white/5")
          }
        >
          <button
            onClick={() => engine.setAutopilot(!engine.autopilot.on)}
            className={"text-xs font-extrabold " + (engine.autopilot.on ? "text-emerald-300" : "text-white/80")}
          >
            🤖 AUTOPILOT {engine.autopilot.on ? "ON" : "OFF"}
          </button>
          <select
            value={engine.autopilot.bars}
            onChange={(e) => engine.setAutopilot(engine.autopilot.on, +e.target.value)}
            className="rounded-md bg-black/50 px-1.5 py-1 text-[11px] outline-none"
          >
            {[2, 4, 8, 16, 32].map((b) => (
              <option key={b} value={b}>
                every {b} bars
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
