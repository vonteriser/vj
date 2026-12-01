// Local audio analysis (Web Audio). Nothing leaves the machine.

export type AudioSource = "off" | "mic" | "system" | "file";

export class AudioInput {
  active = false;
  source: AudioSource = "off";
  label = "";
  error = "";
  bass = 0;
  mid = 0;
  high = 0;
  level = 0;
  kick = 0;
  playing = false;
  bpmEstimate = 0;

  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private data = new Uint8Array(1024);
  private node: AudioNode | null = null;
  private stream: MediaStream | null = null;
  private el: HTMLAudioElement | null = null;
  private url = "";
  private peak = { bass: 0.2, mid: 0.2, high: 0.2 };
  private avgBass = 0;
  private lastBeat = 0;
  private intervals: number[] = [];

  private ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.6;
    this.data = new Uint8Array(this.analyser.frequencyBinCount);
  }

  stop() {
    this.node?.disconnect();
    this.node = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.el) {
      this.el.pause();
      this.el.src = "";
      this.el = null;
    }
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = "";
    this.active = false;
    this.source = "off";
    this.label = "";
    this.playing = false;
    this.bass = this.mid = this.high = this.level = this.kick = 0;
    this.bpmEstimate = 0;
    this.intervals = [];
  }

  async startMic() {
    this.stop();
    this.error = "";
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      this.ensureCtx();
      this.stream = stream;
      this.node = this.ctx!.createMediaStreamSource(stream);
      this.node.connect(this.analyser!);
      this.active = true;
      this.source = "mic";
      this.label = "Microphone / line-in";
    } catch (e) {
      this.error = "Microphone blocked or unavailable. Allow mic access in the browser.";
      throw e;
    }
  }

  async startSystem() {
    this.stop();
    this.error = "";
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      if (stream.getAudioTracks().length === 0) {
        stream.getTracks().forEach((t) => t.stop());
        this.error = "No audio was shared. Tick 'Share tab/system audio' in the picker.";
        throw new Error(this.error);
      }
      stream.getVideoTracks().forEach((t) => t.stop());
      this.ensureCtx();
      const a = new MediaStream(stream.getAudioTracks());
      this.stream = a;
      this.node = this.ctx!.createMediaStreamSource(a);
      this.node.connect(this.analyser!);
      this.active = true;
      this.source = "system";
      this.label = "System / tab audio";
      a.getAudioTracks()[0].addEventListener("ended", () => this.stop());
    } catch (e) {
      if (!this.error) this.error = "System audio capture was cancelled or isn't supported (use Chrome/Edge).";
      throw e;
    }
  }

  async startFile(file: File) {
    this.stop();
    this.error = "";
    this.ensureCtx();
    const el = new Audio();
    el.crossOrigin = "anonymous";
    this.url = URL.createObjectURL(file);
    el.src = this.url;
    el.loop = true;
    this.el = el;
    const node = this.ctx!.createMediaElementSource(el);
    node.connect(this.analyser!);
    this.analyser!.connect(this.ctx!.destination);
    this.node = node;
    this.active = true;
    this.source = "file";
    this.label = file.name;
    await el.play();
    this.playing = true;
  }

  togglePlay() {
    if (!this.el) return;
    if (this.el.paused) {
      void this.el.play();
      this.playing = true;
    } else {
      this.el.pause();
      this.playing = false;
    }
  }

  /** call every frame */
  update(dt: number, nowMs: number) {
    this.kick *= Math.exp(-dt * 7);
    if (!this.active || !this.analyser || !this.ctx) return;
    this.analyser.getByteFrequencyData(this.data);
    const binHz = this.ctx.sampleRate / this.analyser.fftSize;
    const avg = (lo: number, hi: number) => {
      const a = Math.max(1, Math.floor(lo / binHz));
      const b = Math.min(this.data.length - 1, Math.ceil(hi / binHz));
      let s = 0;
      for (let i = a; i <= b; i++) s += this.data[i];
      return s / (b - a + 1) / 255;
    };
    const rawB = avg(30, 150);
    const rawM = avg(150, 2000);
    const rawH = avg(2000, 10000);
    // adaptive gain so quiet and loud sources both look good
    const p = this.peak;
    p.bass = Math.max(rawB, p.bass * Math.exp(-dt * 0.25), 0.12);
    p.mid = Math.max(rawM, p.mid * Math.exp(-dt * 0.25), 0.08);
    p.high = Math.max(rawH, p.high * Math.exp(-dt * 0.25), 0.05);
    const nb = rawB / p.bass,
      nm = rawM / p.mid,
      nh = rawH / p.high;
    const sm = (cur: number, v: number) => cur + (v - cur) * (v > cur ? 0.6 : 0.15);
    this.bass = sm(this.bass, nb);
    this.mid = sm(this.mid, nm);
    this.high = sm(this.high, nh);
    this.level = (this.bass + this.mid + this.high) / 3;

    // beat detection: bass energy jumps above its running average
    this.avgBass += (rawB - this.avgBass) * Math.min(1, dt * 3);
    if (rawB > this.avgBass * 1.28 + 0.03 && nb > 0.55 && nowMs - this.lastBeat > 230) {
      if (this.lastBeat) {
        const iv = nowMs - this.lastBeat;
        if (iv < 1000) {
          this.intervals.push(iv);
          if (this.intervals.length > 12) this.intervals.shift();
          if (this.intervals.length >= 6) {
            const sorted = [...this.intervals].sort((a, b) => a - b);
            const med = sorted[Math.floor(sorted.length / 2)];
            let bpm = 60000 / med;
            while (bpm < 80) bpm *= 2;
            while (bpm > 180) bpm /= 2;
            this.bpmEstimate = Math.round(bpm);
          }
        }
      }
      this.lastBeat = nowMs;
      this.kick = 1;
    }
  }

  /** raw spectrum for UI meters */
  bars(n: number): number[] {
    const out: number[] = [];
    if (!this.active) return new Array(n).fill(0);
    const usable = Math.floor(this.data.length * 0.5);
    for (let i = 0; i < n; i++) {
      const a = Math.floor(Math.pow(i / n, 2) * usable);
      const b = Math.max(a + 1, Math.floor(Math.pow((i + 1) / n, 2) * usable));
      let s = 0;
      for (let j = a; j < b; j++) s += this.data[j];
      out.push(s / (b - a) / 255);
    }
    return out;
  }
}
