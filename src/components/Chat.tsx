import { useEffect, useRef, useState } from "react";
import { EXAMPLE_PROMPTS } from "../engine/prompt";
import { Look, gradientCss } from "../engine/params";

export interface Msg {
  id: number;
  role: "user" | "bot";
  text: string;
  look?: Look;
  tags?: string[];
}

interface Props {
  messages: Msg[];
  typing: boolean;
  onSend: (text: string) => void;
  onRecall: (look: Look) => void;
  onSavePad: (look: Look, idx: number) => void;
}

export function Chat({ messages, typing, onSend, onRecall, onSavePad }: Props) {
  const [value, setValue] = useState("");
  const [hist, setHist] = useState<string[]>([]);
  const [hi, setHi] = useState(-1);
  const [saving, setSaving] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, typing]);

  const send = (t = value) => {
    const s = t.trim();
    if (!s) return;
    onSend(s);
    setHist((h) => [s, ...h].slice(0, 50));
    setHi(-1);
    setValue("");
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035]">
      <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-fuchsia-500 to-cyan-400 text-lg shadow-lg shadow-fuchsia-500/30">
          🎛️
        </div>
        <div className="min-w-0">
          <div className="text-sm font-bold leading-tight">VJ Assistant</div>
          <div className="truncate text-[11px] text-white/50">Describe the visual. I make it live — 100% on this computer.</div>
        </div>
        <span className="ml-auto flex items-center gap-1.5 text-[11px] text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> offline
        </span>
      </div>

      <div className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.map((m) => (
          <div key={m.id} className={"pop flex " + (m.role === "user" ? "justify-end" : "justify-start")}>
            <div
              className={
                "max-w-[92%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed " +
                (m.role === "user"
                  ? "rounded-br-md bg-gradient-to-br from-fuchsia-600 to-violet-600 text-white"
                  : "rounded-bl-md border border-white/10 bg-white/[0.06] text-white/90")
              }
            >
              <div className="whitespace-pre-wrap">{m.text}</div>
              {m.look && (
                <div className="mt-2.5 space-y-2">
                  <div className="h-1.5 w-full rounded-full" style={{ background: gradientCss(m.look.colors) }} />
                  {m.tags && m.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.tags.map((t, i) => (
                        <span key={i} className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/80">
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <button
                      onClick={() => onRecall(m.look!)}
                      className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/20"
                    >
                      ↺ Recall
                    </button>
                    {saving === m.id ? (
                      <span className="flex items-center gap-1">
                        <span className="text-[11px] text-white/60">pad:</span>
                        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                          <button
                            key={i}
                            onClick={() => {
                              onSavePad(m.look!, i);
                              setSaving(null);
                            }}
                            className="h-5 w-5 rounded bg-fuchsia-500/30 text-[10px] font-bold hover:bg-fuchsia-500"
                          >
                            {i + 1}
                          </button>
                        ))}
                      </span>
                    ) : (
                      <button
                        onClick={() => setSaving(m.id)}
                        className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/20"
                      >
                        💾 Save to pad
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
        {typing && (
          <div className="flex justify-start">
            <div className="typing rounded-2xl rounded-bl-md border border-white/10 bg-white/[0.06] px-3 py-3">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-white/10 p-3">
        <div className="scroll-thin -mx-1 mb-2.5 flex gap-1.5 overflow-x-auto px-1 pb-1.5">
          <button
            onClick={() => send("random")}
            className="shrink-0 rounded-full bg-gradient-to-r from-fuchsia-500/30 to-cyan-400/30 px-3 py-1 text-[11px] font-semibold hover:from-fuchsia-500/60 hover:to-cyan-400/60"
          >
            🎲 Surprise me
          </button>
          {EXAMPLE_PROMPTS.map((p) => (
            <button
              key={p}
              onClick={() => send(p)}
              className="shrink-0 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] text-white/75 hover:border-fuchsia-400/60 hover:text-white"
            >
              {p.length > 34 ? p.slice(0, 33) + "…" : p}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-center gap-2"
        >
          <input
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp" && hist.length) {
                e.preventDefault();
                const n = Math.min(hist.length - 1, hi + 1);
                setHi(n);
                setValue(hist[n]);
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                const n = hi - 1;
                setHi(n);
                setValue(n >= 0 ? hist[n] : "");
              }
            }}
            placeholder='e.g. "neon tunnel, fast, purple and cyan" or "help"'
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-fuchsia-400/70 focus:ring-2 focus:ring-fuchsia-500/20"
          />
          <button
            type="submit"
            className="rounded-xl bg-gradient-to-br from-fuchsia-500 to-violet-600 px-4 py-3 text-sm font-bold shadow-lg shadow-fuchsia-600/30 transition hover:brightness-110 active:scale-95"
          >
            Send ➤
          </button>
        </form>
      </div>
    </div>
  );
}
