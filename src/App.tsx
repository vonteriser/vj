import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chat, Msg } from "./components/Chat";
import { Controls } from "./components/Controls";
import { Guide } from "./components/Guide";
import { Header, Mode } from "./components/Header";
import { OutputView } from "./components/OutputView";
import { Pads } from "./components/Pads";
import { Stage } from "./components/Stage";
import { Engine } from "./engine/engine";
import { probeGPU } from "./engine/gpu";
import { DEFAULT_PADS, Look, Preset, baseLook, cloneLook, sceneInfo } from "./engine/params";
import { HELP_TEXT, interpret, paletteName } from "./engine/prompt";
import { loadPads, savePads } from "./hooks";

const WELCOME: Msg = {
  id: 1,
  role: "bot",
  text:
    "Hi! I'm your VJ assistant 👋 Tell me the visual you want and I'll render it live on this computer — GPU if you have one, CPU if not.\n\n" +
    "Try: “neon tunnel, fast, purple and cyan, glitchy” — or tap a suggestion below. You can add a title in quotes, like \"ANNUAL DAY 2026\".",
};

export default function App() {
  const isOutput = useMemo(() => new URLSearchParams(window.location.search).has("output"), []);
  return isOutput ? <OutputView /> : <Studio />;
}

function Studio() {
  const engine = useMemo(() => new Engine(), []);
  const gpu = useMemo(() => probeGPU(), []);
  const [mode, setModeState] = useState<Mode>(() => (localStorage.getItem("promptvj.mode") as Mode) || "auto");
  const [forceCpu, setForceCpu] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([WELCOME]);
  const [typing, setTyping] = useState(false);
  const [pads, setPads] = useState<Preset[]>(loadPads);
  const [guide, setGuide] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const idRef = useRef(2);
  const toastTimer = useRef(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const failed = useRef(false);

  const kind: "gpu" | "cpu" = useMemo(() => {
    if (forceCpu || !gpu.available) return "cpu";
    if (mode === "cpu") return "cpu";
    if (mode === "gpu") return "gpu";
    return gpu.software ? "cpu" : "gpu";
  }, [mode, gpu, forceCpu]);

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(""), 4200);
  }, []);

  const addMsg = useCallback((m: Omit<Msg, "id">) => {
    setMessages((prev) => [...prev, { ...m, id: idRef.current++ }]);
  }, []);

  const setMode = (m: Mode) => {
    localStorage.setItem("promptvj.mode", m);
    failed.current = false;
    setForceCpu(false);
    setModeState(m);
  };

  const onFail = useCallback(
    (reason: string) => {
      if (failed.current) return;
      failed.current = true;
      console.warn("Renderer failed:", reason);
      setForceCpu(true);
      toast("GPU renderer failed — switched to CPU mode automatically.");
      addMsg({ role: "bot", text: "⚠️ The GPU renderer hit a problem, so I switched to the CPU renderer. Everything still works!" });
    },
    [toast, addMsg]
  );

  // wiring: projector sync, autopilot messages
  useEffect(() => {
    const off = engine.initMaster();
    engine.onRendererFail = onFail;
    engine.onAuto = (look) => {
      addMsg({
        role: "bot",
        text: `🤖 Autopilot → ${sceneInfo(look.scene).name}`,
        look: cloneLook(look),
        tags: [paletteName(look.colors)],
      });
    };
    return off;
  }, [engine, onFail, addMsg]);

  // ----- chat handling
  const handleSend = useCallback(
    (text: string) => {
      addMsg({ role: "user", text });
      setTyping(true);
      window.setTimeout(() => {
        const r = interpret(text, engine.target);
        switch (r.action) {
          case "random":
            engine.randomize();
            break;
          case "next":
            engine.sceneStep(1);
            break;
          case "prev":
            engine.sceneStep(-1);
            break;
          case "blackout":
            engine.toggleBlackout();
            break;
          case "blackout-off":
            engine.toggleBlackout(false);
            break;
          case "flash":
            engine.doFlash();
            break;
          case "autopilot-on":
            engine.setAutopilot(true, r.autoBars);
            break;
          case "autopilot-off":
            engine.setAutopilot(false);
            break;
          case "reset":
            engine.setLook(baseLook("tunnel", "cyberpunk", engine.target.text));
            break;
          case "help":
            break;
        }
        if (r.look) engine.setLook(r.look);
        if (r.bpm) engine.setBpm(r.bpm);

        const shown = r.action === "random" || r.action === "next" || r.action === "prev" || r.action === "reset" ? engine.target : r.look;
        const tags =
          r.action === "random" || r.action === "next" || r.action === "prev"
            ? [sceneInfo(engine.target.scene).name, paletteName(engine.target.colors)]
            : r.tags;
        setTyping(false);
        addMsg({
          role: "bot",
          text: r.action === "help" ? HELP_TEXT : r.reply,
          look: shown ? cloneLook(shown) : undefined,
          tags,
        });
      }, 320);
    },
    [engine, addMsg]
  );

  // ----- pads
  const triggerPad = useCallback(
    (i: number) => {
      const p = pads[i];
      if (!p) return;
      const look = cloneLook(p.look);
      // keep the current title unless the pad has its own
      if (!look.text && engine.target.text) look.text = engine.target.text;
      engine.setLook(look);
    },
    [pads, engine]
  );

  const savePad = useCallback(
    (look: Look, i: number) => {
      setPads((prev) => {
        const next = prev.map((p) => p);
        next[i] = { name: sceneInfo(look.scene).name, look: cloneLook(look) };
        savePads(next);
        return next;
      });
      toast(`Saved to pad ${i + 1}`);
    },
    [toast]
  );

  // ----- hotkeys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typingNow = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT");
      if (e.key === "Escape") {
        setGuide(false);
        return;
      }
      if (typingNow || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k >= "1" && k <= "8") triggerPad(+k - 1);
      else if (k === " ") {
        e.preventDefault();
        engine.doFlash();
      } else if (k === "b") engine.toggleBlackout();
      else if (k === "r") engine.randomize();
      else if (k === "n") engine.sceneStep(1);
      else if (k === "p") engine.sceneStep(-1);
      else if (k === "f") {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void wrapRef.current?.requestFullscreen();
      } else if (k === "/") {
        e.preventDefault();
        document.querySelector<HTMLInputElement>('input[placeholder^="e.g."]')?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [engine, triggerPad]);

  return (
    <div className="flex h-full min-h-screen flex-col bg-[radial-gradient(ellipse_at_top,#1a0f2e_0%,#06060b_55%)]">
      <Header
        engine={engine}
        mode={mode}
        setMode={setMode}
        kind={kind}
        gpu={gpu}
        toast={toast}
        openGuide={() => setGuide(true)}
      />

      <main className="mx-auto grid w-full max-w-[1800px] flex-1 gap-4 p-4 lg:h-[calc(100vh-61px)] lg:grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_460px]">
        <div className="scroll-thin min-w-0 space-y-4 lg:overflow-y-auto lg:pr-1">
          <Stage engine={engine} kind={kind} wrapRef={wrapRef} onFail={onFail} gpuName={gpu.renderer} />
          <Pads
            pads={pads}
            activeScene={engine.target.scene}
            onTrigger={triggerPad}
            onSave={(i) => savePad(engine.target, i)}
            onReset={() => {
              const d = DEFAULT_PADS.map((p) => ({ name: p.name, look: cloneLook(p.look) }));
              setPads(d);
              savePads(d);
              toast("Pads reset to defaults");
            }}
          />
          <Controls engine={engine} />
        </div>

        <div className="h-[640px] min-h-0 lg:h-full">
          <Chat
            messages={messages}
            typing={typing}
            onSend={handleSend}
            onRecall={(l) => engine.setLook(cloneLook(l))}
            onSavePad={savePad}
          />
        </div>
      </main>

      {toastMsg && (
        <div className="pop fixed bottom-6 left-1/2 z-[60] max-w-[90vw] -translate-x-1/2 rounded-xl border border-white/15 bg-[#14141f]/95 px-5 py-3 text-sm shadow-2xl backdrop-blur">
          {toastMsg}
        </div>
      )}
      {guide && <Guide onClose={() => setGuide(false)} />}
    </div>
  );
}
