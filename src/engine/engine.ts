import { AudioInput } from "./audio";
import { CPURenderer } from "./cpu";
import { GPURenderer } from "./gpu";
import {
  FrameState,
  Look,
  NUMERIC_KEYS,
  RGB,
  Renderer,
  SCENES,
  baseLook,
  cloneLook,
  sanitize,
} from "./params";
import { randomLook } from "./prompt";

interface ExtAudio {
  active: boolean;
  bass: number;
  mid: number;
  high: number;
  level: number;
  kick: number;
}

interface SyncMsg {
  type: "vj-state";
  look: Look;
  bpm: number;
  blackout: boolean;
  flashTick: number;
  sceneTick: number;
  time: number;
  beatClock: number;
  audio: ExtAudio;
  quality: number;
}

const CHANNEL = "promptvj-sync";

export class Engine {
  target: Look = baseLook("tunnel");
  cur: Look = baseLook("tunnel");
  bpm = 124;
  blackout = false;
  quality = 0.8;
  autopilot = { on: false, bars: 8 };
  isOutput = false;

  readonly audio = new AudioInput();
  renderer: Renderer | null = null;
  canvas: HTMLCanvasElement | null = null;

  version = 0;
  recording = false;
  live = { fps: 0, bass: 0, mid: 0, high: 0, kick: 0, beat: 0, bpmEst: 0 };
  outputsAlive = 0;

  onAuto?: (look: Look) => void;
  onRendererFail?: (reason: string) => void;

  private listeners = new Set<() => void>();
  private time = 0;
  private beatClock = 0;
  private trans = 0;
  private flash = 0;
  private blackAmt = 0;
  private flashTick = 0;
  private sceneTick = 0;
  private autoIdx = 0;
  private raf = 0;
  private last = 0;
  private frames = 0;
  private fpsT = 0;
  private fpsN = 0;
  private ext: ExtAudio | null = null;
  private bc: BroadcastChannel | null = null;
  private outWins: Window[] = [];
  private lastAlive = 0;
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private sizeKey = "";

  constructor() {
    this.cur = cloneLook(this.target);
  }

  // ---------------------------------------------------------------- store
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getVersion = () => this.version;
  touch() {
    this.notify();
  }
  private notify() {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  // ---------------------------------------------------------------- control API
  setLook(look: Look, burst = true) {
    const l = sanitize(look);
    if (burst && (l.scene !== this.target.scene || l.symmetry !== this.target.symmetry)) this.trans = 1;
    if (l.scene !== this.target.scene) this.sceneTick++;
    this.target = l;
    this.notify();
  }

  patch(p: Partial<Look>) {
    this.setLook({ ...this.target, ...p });
  }

  setColor(i: number, c: RGB) {
    const colors = this.target.colors.map((x) => [...x] as RGB);
    colors[i] = c;
    this.patch({ colors });
  }

  setBpm(b: number) {
    this.bpm = Math.min(200, Math.max(60, Math.round(b)));
    this.notify();
  }

  setQuality(q: number) {
    this.quality = q;
    this.notify();
  }

  toggleBlackout(v?: boolean) {
    this.blackout = v ?? !this.blackout;
    this.notify();
  }

  doFlash() {
    this.flash = 1;
    this.flashTick++;
  }

  setAutopilot(on: boolean, bars?: number) {
    this.autopilot = { on, bars: bars ?? this.autopilot.bars };
    this.autoIdx = Math.floor(this.beatClock / (this.autopilot.bars * 4));
    this.notify();
  }

  sceneStep(dir: 1 | -1) {
    const i = SCENES.findIndex((s) => s.id === this.target.scene);
    const n = SCENES[(i + dir + SCENES.length) % SCENES.length];
    this.patch({ scene: n.id });
  }

  randomize() {
    this.setLook(randomLook(this.target));
  }

  // ---------------------------------------------------------------- canvas / renderer
  attach(canvas: HTMLCanvasElement, kind: "gpu" | "cpu") {
    this.detach();
    this.canvas = canvas;
    this.sizeKey = "";
    try {
      this.renderer = kind === "gpu" ? new GPURenderer(canvas) : new CPURenderer(canvas);
    } catch (e) {
      this.renderer = null;
      this.canvas = null;
      throw e;
    }
    this.notify();
    this.start();
  }

  detach() {
    this.stop();
    this.renderer?.dispose();
    this.renderer = null;
    this.canvas = null;
  }

  private start() {
    if (this.raf) return;
    this.last = performance.now();
    const tick = (now: number) => {
      this.raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, Math.max(0.001, (now - this.last) / 1000));
      this.last = now;
      this.frame(dt, now);
    };
    this.raf = requestAnimationFrame(tick);
  }

  private stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  // ---------------------------------------------------------------- frame
  private frame(dt: number, now: number) {
    // smooth look towards target
    const k = 1 - Math.exp(-dt * 5);
    const c = this.cur,
      t = this.target;
    for (const key of NUMERIC_KEYS) c[key] += (t[key] - c[key]) * k;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) c.colors[i][j] += (t.colors[i][j] - c.colors[i][j]) * k;
    c.scene = t.scene;
    c.symmetry = t.symmetry;
    c.text = t.text;

    // audio
    let a: ExtAudio | null = null;
    if (this.isOutput) a = this.ext && this.ext.active ? this.ext : null;
    else {
      this.audio.update(dt, now);
      if (this.audio.active) a = this.audio;
    }

    this.beatClock += dt * (this.bpm / 60);
    const beat = this.beatClock % 1;
    const clockKick = Math.pow(1 - beat, 3);

    let bass: number, mid: number, high: number, kick: number, level: number;
    if (a) {
      bass = a.bass;
      mid = a.mid;
      high = a.high;
      kick = a.kick;
      level = a.level;
    } else {
      // no audio: tempo-driven simulation so visuals still groove
      const ph = this.beatClock * Math.PI * 2;
      bass = clockKick * 0.85;
      mid = 0.35 + 0.25 * Math.sin(ph * 0.5) + 0.2 * clockKick;
      high = 0.3 + 0.3 * Math.abs(Math.sin(ph * 2));
      kick = clockKick;
      level = (bass + mid + high) / 3;
    }
    const react = c.react;

    this.time += dt * c.speed;
    this.trans = Math.max(0, this.trans - dt * 1.8);
    this.flash = Math.max(0, this.flash - dt * 3);
    this.blackAmt += ((this.blackout ? 1 : 0) - this.blackAmt) * (1 - Math.exp(-dt * 8));

    // autopilot (master only)
    if (!this.isOutput && this.autopilot.on) {
      const idx = Math.floor(this.beatClock / (this.autopilot.bars * 4));
      if (idx !== this.autoIdx) {
        this.autoIdx = idx;
        const l = randomLook(this.target);
        this.setLook(l);
        this.onAuto?.(l);
      }
    }

    const f: FrameState = {
      look: c,
      time: this.time,
      dt,
      dts: dt * c.speed,
      beat,
      kick: Math.min(1.5, kick * react),
      bass: Math.min(1.5, bass * react),
      mid: Math.min(1.5, mid * (0.5 + react * 0.5)),
      high: Math.min(1.5, high * (0.5 + react * 0.5)),
      level,
      trans: this.trans,
      flash: this.flash,
      black: this.blackAmt,
    };

    // draw
    if (this.renderer && this.canvas) {
      const cv = this.canvas;
      const w = cv.clientWidth,
        h = cv.clientHeight;
      if (w > 0 && h > 0) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        let cw = Math.round(w * dpr),
          ch = Math.round(h * dpr);
        const cap = Math.min(1, 2200 / Math.max(cw, ch));
        cw = Math.max(2, Math.round(cw * cap));
        ch = Math.max(2, Math.round(ch * cap));
        const key = `${cw}x${ch}x${this.quality.toFixed(2)}`;
        if (key !== this.sizeKey) {
          this.sizeKey = key;
          this.renderer.resize(cw, ch, this.quality);
        }
        try {
          this.renderer.render(f);
        } catch (e) {
          this.onRendererFail?.(String(e));
        }
        if (this.renderer?.lost) this.onRendererFail?.("GPU context lost");
      }
    }

    // live stats
    const lv = this.live;
    lv.bass = bass;
    lv.mid = mid;
    lv.high = high;
    lv.kick = kick;
    lv.beat = beat;
    lv.bpmEst = this.audio.bpmEstimate;
    this.fpsN++;
    if (now - this.fpsT > 500) {
      lv.fps = Math.round((this.fpsN * 1000) / (now - this.fpsT));
      this.fpsN = 0;
      this.fpsT = now;
    }

    // projector sync
    this.frames++;
    if (!this.isOutput && this.frames % 2 === 0) {
      if (now - this.lastAlive > 5000) this.outputsAlive = 0;
      this.outWins = this.outWins.filter((w) => !w.closed);
      if (this.outputsAlive || this.outWins.length) this.broadcast();
    }
  }

  // ---------------------------------------------------------------- projector window
  private message(): SyncMsg {
    return {
      type: "vj-state",
      look: this.target,
      bpm: this.bpm,
      blackout: this.blackout,
      flashTick: this.flashTick,
      sceneTick: this.sceneTick,
      time: this.time,
      beatClock: this.beatClock,
      audio: {
        active: this.audio.active,
        bass: this.audio.bass,
        mid: this.audio.mid,
        high: this.audio.high,
        level: this.audio.level,
        kick: this.audio.kick,
      },
      quality: this.quality,
    };
  }

  private broadcast() {
    const m = this.message();
    this.bc?.postMessage(m);
    for (const w of this.outWins) {
      try {
        w.postMessage(m, "*");
      } catch {
        /* ignore */
      }
    }
  }

  /** master: listen for projector windows announcing themselves */
  initMaster() {
    this.isOutput = false;
    if (typeof BroadcastChannel !== "undefined" && location.protocol !== "file:") {
      this.bc = new BroadcastChannel(CHANNEL);
      this.bc.onmessage = (e) => this.onMasterMsg(e.data);
    }
    const handler = (e: MessageEvent) => this.onMasterMsg(e.data);
    window.addEventListener("message", handler);
    return () => {
      window.removeEventListener("message", handler);
      this.bc?.close();
      this.bc = null;
    };
  }

  private onMasterMsg(d: { type?: string }) {
    if (d && (d.type === "vj-alive" || d.type === "vj-ready")) {
      this.lastAlive = performance.now();
      this.outputsAlive = 1;
      if (d.type === "vj-ready") this.broadcast();
      this.notify();
    }
  }

  openOutput() {
    const base = location.href.split("#")[0].split("?")[0];
    const w = window.open(base + "?output=1", "promptvj-output", "popup=yes,width=1280,height=720");
    if (w) {
      this.outWins.push(w);
      this.lastAlive = performance.now();
      this.outputsAlive = 1;
      this.notify();
    }
    return !!w;
  }

  /** projector window: receive state from the control window */
  initOutput() {
    this.isOutput = true;
    const apply = (m: SyncMsg) => {
      if (!m || m.type !== "vj-state") return;
      if (m.sceneTick !== this.sceneTick) this.trans = 1;
      this.sceneTick = m.sceneTick;
      this.target = sanitize(m.look);
      this.bpm = m.bpm;
      this.blackout = m.blackout;
      if (m.flashTick !== this.flashTick) {
        this.flashTick = m.flashTick;
        this.flash = 1;
      }
      this.ext = m.audio;
      this.quality = m.quality;
      if (Math.abs(this.time - m.time) > 0.4) this.time = m.time;
      const d = ((m.beatClock - this.beatClock) % 1 + 1.5) % 1 - 0.5;
      if (Math.abs(d) > 0.08) this.beatClock = m.beatClock;
      this.notify();
    };
    const handler = (e: MessageEvent) => apply(e.data);
    window.addEventListener("message", handler);
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined" && location.protocol !== "file:") {
      bc = new BroadcastChannel(CHANNEL);
      bc.onmessage = (e) => apply(e.data);
    }
    const hello = (type: string) => {
      bc?.postMessage({ type });
      try {
        window.opener?.postMessage({ type }, "*");
      } catch {
        /* ignore */
      }
    };
    hello("vj-ready");
    const id = window.setInterval(() => hello("vj-alive"), 2000);
    return () => {
      window.removeEventListener("message", handler);
      window.clearInterval(id);
      bc?.close();
    };
  }

  // ---------------------------------------------------------------- recording / snapshot
  startRecording() {
    if (!this.canvas || this.recording) return;
    if (typeof MediaRecorder === "undefined" || typeof this.canvas.captureStream !== "function") {
      throw new Error("This browser cannot record canvas video. Try the latest Chrome or Edge over HTTPS.");
    }

    const stream = this.canvas.captureStream(30);
    const mimes = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    const mimeType = mimes.find((m) => MediaRecorder.isTypeSupported(m));
    // Do not pass an undefined mimeType: some browsers reject that options object.
    const options: MediaRecorderOptions = { videoBitsPerSecond: 8_000_000 };
    if (mimeType) options.mimeType = mimeType;

    try {
      this.rec = new MediaRecorder(stream, options);
      this.chunks = [];
      this.rec.ondataavailable = (e) => {
        if (e.data.size) this.chunks.push(e.data);
      };
      this.rec.onerror = () => {
        stream.getTracks().forEach((track) => track.stop());
        this.recording = false;
        this.notify();
      };
      this.rec.onstop = () => {
        const blob = new Blob(this.chunks, { type: this.rec?.mimeType || mimeType || "video/webm" });
        stream.getTracks().forEach((track) => track.stop());
        this.recording = false;
        this.notify();
        if (!blob.size) throw new Error("The recording was empty. Please try again.");
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `promptvj-${new Date().toISOString().replace(/[:.]/g, "-")}.webm`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      };
      this.rec.start(500);
      this.recording = true;
      this.notify();
    } catch (error) {
      stream.getTracks().forEach((track) => track.stop());
      this.rec = null;
      throw error;
    }
  }

  stopRecording() {
    if (this.rec && this.rec.state !== "inactive") this.rec.stop();
  }

  snapshot(): Promise<void> {
    const canvas = this.canvas;
    if (!canvas) return Promise.reject(new Error("The visual canvas is not ready yet."));
    return new Promise((resolve, reject) => {
      const filename = `promptvj-${Date.now()}.png`;
      const downloadUrl = (url: string) => {
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        if (url.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(url), 10_000);
      };
      try {
        canvas.toBlob((blob) => {
          if (blob) {
            downloadUrl(URL.createObjectURL(blob));
            resolve();
            return;
          }
          // Fallback for browsers / graphics drivers that return a null Blob.
          try {
            downloadUrl(canvas.toDataURL("image/png"));
            resolve();
          } catch {
            reject(new Error("Could not export this canvas. Try switching to CPU mode."));
          }
        }, "image/png");
      } catch {
        reject(new Error("Screenshot export failed. Try switching to CPU mode and retry."));
      }
    });
  }
}
