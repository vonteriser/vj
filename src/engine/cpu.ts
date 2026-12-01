import { FrameState, RGB, Renderer } from "./params";
import { makeTextCanvas } from "./text";

const TAU = Math.PI * 2;
const fract = (x: number) => x - Math.floor(x);
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash1 = (x: number, y: number) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);

interface Star {
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  c: number;
}

function mkCanvas(w = 2, h = 2) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Pure-CPU renderer: Canvas2D drawing for geometry scenes and per-pixel JavaScript
 * (low-res, upscaled) for plasma / fractal / voronoi. Works on any machine.
 */
export class CPURenderer implements Renderer {
  kind = "cpu" as const;
  info = "Canvas2D · JavaScript";
  lost = false;

  private ctx: CanvasRenderingContext2D;
  private scn = mkCanvas();
  private sctx = this.scn.getContext("2d")!;
  private mid = mkCanvas();
  private mctx = this.mid.getContext("2d")!;
  private tmp = mkCanvas();
  private pix = mkCanvas();
  private pctx = this.pix.getContext("2d")!;
  private low = mkCanvas();
  private lctx = this.low.getContext("2d")!;
  private lowData: ImageData = new ImageData(2, 2);
  private w = 2;
  private h = 2;
  private lw = 2;
  private lh = 2;
  private stars: Star[] = [];
  private lut = new Uint8ClampedArray(256 * 3);
  private canFilter = false;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas2D not available");
    this.ctx = ctx;
    this.canFilter = typeof (ctx as unknown as { filter?: string }).filter === "string";
    for (let i = 0; i < 400; i++) this.stars.push({ x: 0, y: 0, z: 0, px: 0, py: 0, c: Math.random() });
    for (const s of this.stars) this.resetStar(s, true);
  }

  private resetStar(s: Star, anyDepth: boolean) {
    s.x = (Math.random() - 0.5) * 2;
    s.y = (Math.random() - 0.5) * 2;
    s.z = anyDepth ? Math.random() : 1;
    s.px = NaN;
    s.py = NaN;
    s.c = Math.random();
  }

  resize(cw: number, ch: number, q: number) {
    const s = Math.min(1, 1280 / cw) * (0.4 + 0.6 * q);
    const w = Math.max(160, Math.round(cw * s));
    const h = Math.max(90, Math.round((w * ch) / cw));
    const lw = Math.round(90 + 150 * q);
    const lh = Math.max(8, Math.round((lw * h) / w));
    if (w !== this.w || h !== this.h) {
      this.w = w;
      this.h = h;
      for (const c of [this.canvas, this.scn, this.mid, this.tmp]) {
        c.width = w;
        c.height = h;
      }
    }
    if (lw !== this.lw || lh !== this.lh) {
      this.lw = lw;
      this.lh = lh;
      this.low.width = lw;
      this.low.height = lh;
      this.lowData = this.lctx.createImageData(lw, lh);
    }
  }

  // palette lookup
  private buildLut(cols: RGB[]) {
    for (let i = 0; i < 256; i++) {
      const t = (i / 256) * 3;
      const k = Math.floor(t);
      let f = t - k;
      f = f * f * (3 - 2 * f);
      const a = cols[k % 3];
      const b = cols[(k + 1) % 3];
      this.lut[i * 3] = (a[0] + (b[0] - a[0]) * f) * 255;
      this.lut[i * 3 + 1] = (a[1] + (b[1] - a[1]) * f) * 255;
      this.lut[i * 3 + 2] = (a[2] + (b[2] - a[2]) * f) * 255;
    }
  }
  private pi(t: number) {
    return (((Math.floor((t - Math.floor(t)) * 256) % 256) + 256) % 256) * 3;
  }
  private css(t: number, a: number) {
    const i = this.pi(t);
    return `rgba(${this.lut[i] | 0},${this.lut[i + 1] | 0},${this.lut[i + 2] | 0},${Math.min(1, Math.max(0, a)).toFixed(3)})`;
  }

  render(f: FrameState) {
    const L = f.look;
    this.buildLut(L.colors);
    this.drawScene(f);
    this.compose(f);
  }

  // ---------------------------------------------------------------- scenes
  private fade(a: number) {
    const c = this.sctx;
    c.globalCompositeOperation = "source-over";
    c.fillStyle = `rgba(0,0,0,${a})`;
    c.fillRect(0, 0, this.w, this.h);
  }

  private drawScene(f: FrameState) {
    switch (f.look.scene) {
      case "tunnel":
        return this.tunnel(f);
      case "plasma":
        return this.plasma(f);
      case "fractal":
        return this.fractal(f);
      case "ripples":
        return this.ripples(f);
      case "synthwave":
        return this.synth(f);
      case "blobs":
        return this.blobs(f);
      case "voronoi":
        return this.voronoi(f);
      case "starfield":
        return this.starfield(f);
      case "waves":
        return this.waves(f);
      case "lasers":
        return this.lasers(f);
    }
  }

  private tunnel(f: FrameState) {
    const c = this.sctx,
      { w, h } = this;
    const L = f.look;
    this.fade(0.3);
    c.globalCompositeOperation = "lighter";
    const cx = w / 2,
      cy = h / 2;
    const u = Math.min(w, h);
    const n = 16,
      sides = 6;
    const maxR = (Math.hypot(w, h) * 0.6) / L.scale;
    c.lineJoin = "round";
    for (let k = 0; k < n; k++) {
      const z = (k / n + f.time * 0.2) % 1;
      const s = Math.pow(z, 2.4) * maxR;
      if (s < 2) continue;
      const rot = f.time * 0.15 + z * 0.8;
      c.strokeStyle = this.css(k / n * 0.5 + f.time * 0.05, Math.min(1, z * 1.6) * 0.9 * L.intensity);
      c.lineWidth = ((1 + z * 7) * (1 + f.kick * 1.5) * u) / 600;
      c.beginPath();
      for (let j = 0; j <= sides; j++) {
        const a = rot + (j / sides) * TAU;
        const x = cx + Math.cos(a) * s,
          y = cy + Math.sin(a) * s;
        if (j === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
    c.lineWidth = (u / 500) * (1 + f.kick);
    for (let j = 0; j < sides; j++) {
      const a = f.time * 0.15 + (j / sides) * TAU;
      c.strokeStyle = this.css(0.3 + f.time * 0.03 + j / sides, 0.35 * L.intensity);
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
      c.stroke();
    }
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, u * 0.3 * (1 + f.bass * 0.6));
    g.addColorStop(0, this.css(0.4 + f.time * 0.05, 0.5 * L.intensity));
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }

  private putLow() {
    this.lctx.putImageData(this.lowData, 0, 0);
    const c = this.sctx;
    c.globalCompositeOperation = "source-over";
    c.imageSmoothingEnabled = true;
    c.drawImage(this.low, 0, 0, this.w, this.h);
  }

  private plasma(f: FrameState) {
    const { lw, lh } = this;
    const d = this.lowData.data;
    const L = f.look;
    const t = f.time * 0.5;
    const sc = 3 * L.scale;
    const bass = 1 + f.bass * 0.5;
    const lut = this.lut;
    let o = 0;
    for (let y = 0; y < lh; y++) {
      for (let x = 0; x < lw; x++) {
        let px = ((x - lw / 2) / lh) * sc;
        let py = ((y - lh / 2) / lh) * sc;
        for (let i = 1; i <= 3; i++) {
          const ox = Math.sin(py * 0.55 * i + t * i * 0.5 + i) * (0.55 / i) * bass;
          const oy = Math.cos(px * 0.5 * i - t * 0.7 * i) * (0.55 / i) * bass;
          px += ox;
          py += oy;
        }
        const v =
          (Math.sin(px * 1.1) + Math.sin(py * 1.3) + Math.sin((px + py) * 0.8) + Math.sin(Math.hypot(px, py) * 1.2 - t * 2)) *
          0.25;
        const b = 0.5 + 0.5 * Math.sin(v * 5 + t);
        const ci = this.pi(v * 0.6 + 0.5 + t * 0.1);
        const vein = Math.pow(1 - Math.abs(Math.sin(v * 6)), 8) * 0.6;
        const m = (0.4 + 0.6 * b * b) * (0.8 + f.kick * 0.4) * L.intensity;
        d[o++] = Math.min(255, lut[ci] * m + 255 * vein * 0.4);
        d[o++] = Math.min(255, lut[ci + 1] * m + 255 * vein * 0.4);
        d[o++] = Math.min(255, lut[ci + 2] * m + 255 * vein * 0.4);
        d[o++] = 255;
      }
    }
    this.putLow();
  }

  private fractal(f: FrameState) {
    const { lw, lh } = this;
    const d = this.lowData.data;
    const L = f.look;
    const t = f.time * 0.25;
    const cr = 0.7885 * Math.cos(t) * (1 + 0.03 * f.bass);
    const ci = 0.7885 * Math.sin(t) * (1 + 0.03 * f.bass);
    const rc = Math.cos(t * 0.3),
      rs = Math.sin(t * 0.3);
    const sc = 1.7 * L.scale;
    const lut = this.lut;
    const MAXIT = 34;
    let o = 0;
    for (let y = 0; y < lh; y++) {
      for (let x = 0; x < lw; x++) {
        const ux = ((x - lw / 2) / lh) * sc,
          uy = ((y - lh / 2) / lh) * sc;
        let zx = ux * rc - uy * rs,
          zy = ux * rs + uy * rc;
        let it = 0;
        let trap2 = 10;
        let trap = 10;
        let r2 = 0;
        for (; it < MAXIT; it++) {
          const nx = zx * zx - zy * zy + cr;
          zy = 2 * zx * zy + ci;
          zx = nx;
          r2 = zx * zx + zy * zy;
          const tt = Math.min(Math.abs(zx), Math.abs(zy));
          if (tt < trap2) trap2 = tt;
          if (r2 < trap * trap) trap = Math.sqrt(r2);
          if (r2 > 64) break;
        }
        let r: number, g: number, b: number;
        const glow = Math.exp(-trap2 * 8) * 0.8 * (1 + f.kick);
        if (it >= MAXIT) {
          const idx = this.pi(trap * 0.8 + 0.2);
          const m = (0.25 + 0.6 * Math.exp(-trap2 * 3)) * 255;
          r = (lut[idx] * m) / 255;
          g = (lut[idx + 1] * m) / 255;
          b = (lut[idx + 2] * m) / 255;
        } else {
          const sm = it - Math.log2(Math.max(Math.log2(r2), 1e-3)) + 4;
          const idx = this.pi(sm * 0.04 + f.time * 0.05);
          const m = (0.35 + 0.9 * Math.exp(-trap2 * 2)) * (0.2 + 0.8 * sstep(1, 12, sm));
          r = lut[idx] * m;
          g = lut[idx + 1] * m;
          b = lut[idx + 2] * m;
        }
        const gi = this.pi(0.7);
        r += lut[gi] * glow;
        g += lut[gi + 1] * glow;
        b += lut[gi + 2] * glow;
        const k = L.intensity;
        d[o++] = Math.min(255, r * k);
        d[o++] = Math.min(255, g * k);
        d[o++] = Math.min(255, b * k);
        d[o++] = 255;
      }
    }
    this.putLow();
  }

  private voronoi(f: FrameState) {
    const { lw, lh } = this;
    const d = this.lowData.data;
    const L = f.look;
    const lut = this.lut;
    const sc = 4 * L.scale;
    const T = f.time;
    // precompute jittered points for a (cells x cells) window around visible area
    const cellsX = Math.ceil(sc * (lw / lh)) + 4;
    const cellsY = Math.ceil(sc) + 4;
    const ox = -cellsX / 2,
      oy = -cellsY / 2;
    const px = new Float32Array(cellsX * cellsY),
      py = new Float32Array(cellsX * cellsY),
      ph = new Float32Array(cellsX * cellsY);
    for (let j = 0; j < cellsY; j++)
      for (let i = 0; i < cellsX; i++) {
        const gx = i + ox,
          gy = j + oy;
        const a = hash1(gx, gy),
          b = hash1(gx + 19.19, gy + 7.7);
        const k = j * cellsX + i;
        px[k] = gx + 0.5 + 0.5 * Math.sin(T * 0.8 + TAU * a);
        py[k] = gy + 0.5 + 0.5 * Math.sin(T * 0.8 + TAU * b);
        ph[k] = hash1(gx * 1.7 + 3, gy * 2.3 + 1);
      }
    let o = 0;
    for (let y = 0; y < lh; y++) {
      for (let x = 0; x < lw; x++) {
        const ux = ((x - lw / 2) / lh) * sc,
          uy = ((y - lh / 2) / lh) * sc;
        const ix = Math.floor(ux),
          iy = Math.floor(uy);
        let md = 99,
          md2 = 99,
          hh = 0;
        for (let jy = -1; jy <= 1; jy++) {
          for (let jx = -1; jx <= 1; jx++) {
            const ci = ix + jx - ox,
              cj = iy + jy - oy;
            if (ci < 0 || cj < 0 || ci >= cellsX || cj >= cellsY) continue;
            const k = cj * cellsX + ci;
            const dx = px[k] - ux,
              dy = py[k] - uy;
            const dd = dx * dx + dy * dy;
            if (dd < md) {
              md2 = md;
              md = dd;
              hh = ph[k];
            } else if (dd < md2) md2 = dd;
          }
        }
        const pulse = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(T * 2 + hh * TAU), 2);
        const cidx = this.pi(hh + T * 0.05);
        const edge = Math.sqrt(md2) - Math.sqrt(md);
        const e = sstep(0.09, 0, edge) * 2 * (1 + f.kick);
        const base = pulse * 0.55 * (1 + f.bass * 0.8);
        const mul = (0.7 + 0.5 * sstep(0.7, 0, Math.sqrt(md))) * L.intensity;
        const ei = this.pi(0.5 + hh);
        d[o++] = Math.min(255, (lut[cidx] * base + lut[ei] * e) * mul);
        d[o++] = Math.min(255, (lut[cidx + 1] * base + lut[ei + 1] * e) * mul);
        d[o++] = Math.min(255, (lut[cidx + 2] * base + lut[ei + 2] * e) * mul);
        d[o++] = 255;
      }
    }
    this.putLow();
  }

  private ripples(f: FrameState) {
    const c = this.sctx,
      { w, h } = this;
    const L = f.look;
    this.fade(0.22);
    c.globalCompositeOperation = "lighter";
    const u = Math.min(w, h);
    const maxR = (Math.hypot(w, h) * 0.55) / L.scale;
    for (let i = 0; i < 4; i++) {
      const cx = w / 2 + (i === 0 ? 0 : Math.sin(f.time * 0.31 + i * 2.1) * 0.55 * u);
      const cy = h / 2 + (i === 0 ? 0 : Math.cos(f.time * 0.27 + i * 1.3 + 1) * 0.55 * u);
      for (let k = 0; k < 9; k++) {
        const z = (k / 9 + f.time * (0.12 + i * 0.03)) % 1;
        const r = z * maxR;
        c.strokeStyle = this.css(i * 0.22 + z * 0.5 + f.time * 0.04, (1 - z) * 0.9 * L.intensity);
        c.lineWidth = ((1.5 + (1 - z) * 5) * (1 + f.kick * 1.2) * u) / 500;
        c.beginPath();
        c.arc(cx, cy, r, 0, TAU);
        c.stroke();
      }
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, u * 0.12);
      g.addColorStop(0, this.css(i * 0.22 + 0.5, 0.5 * L.intensity));
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(cx - u * 0.12, cy - u * 0.12, u * 0.24, u * 0.24);
    }
    // beat ring
    c.strokeStyle = this.css(0.1 + f.beat, (1 - f.beat) * L.intensity);
    c.lineWidth = u / 100;
    c.beginPath();
    c.arc(w / 2, h / 2, f.beat * u * 1.4, 0, TAU);
    c.stroke();
  }

  private synth(f: FrameState) {
    const c = this.sctx,
      { w, h } = this;
    const L = f.look;
    const [c1, c2, c3] = L.colors;
    const rgb = (col: RGB, m = 1, a = 1) =>
      `rgba(${Math.min(255, col[0] * 255 * m) | 0},${Math.min(255, col[1] * 255 * m) | 0},${Math.min(255, col[2] * 255 * m) | 0},${a})`;
    c.globalCompositeOperation = "source-over";
    const hy = h * 0.52;
    const sky = c.createLinearGradient(0, 0, 0, hy);
    sky.addColorStop(0, rgb(c3, 0.12));
    sky.addColorStop(1, rgb(c1, 0.9 * L.intensity));
    c.fillStyle = sky;
    c.fillRect(0, 0, w, hy);
    // stars
    c.fillStyle = "rgba(255,255,255,0.6)";
    for (let i = 0; i < 40; i++) {
      const x = hash1(i, 1) * w,
        y = hash1(i, 2) * hy * 0.7;
      c.fillRect(x, y, 1.5, 1.5);
    }
    // sun
    const u = Math.min(w, h);
    const rad = u * 0.27 * (1 + f.bass * 0.08);
    const sy = hy - u * 0.28;
    c.save();
    c.beginPath();
    c.arc(w / 2, sy, rad, 0, TAU);
    c.clip();
    const sg = c.createLinearGradient(0, sy - rad, 0, sy + rad);
    sg.addColorStop(0, rgb(c2, 1.3));
    sg.addColorStop(1, rgb(c1, 1.3));
    c.fillStyle = sg;
    c.fillRect(w / 2 - rad, sy - rad, rad * 2, rad * 2);
    c.fillStyle = "#000";
    for (let i = 0; i < 9; i++) {
      const yy = sy + rad * (-0.05 + i * 0.13) + ((f.time * 0.5) % 1) * rad * 0.13;
      const hh = rad * 0.01 + i * rad * 0.012;
      if (yy < hy) c.fillRect(w / 2 - rad, yy, rad * 2, hh);
    }
    c.restore();
    c.globalCompositeOperation = "lighter";
    const halo = c.createRadialGradient(w / 2, sy, rad * 0.8, w / 2, sy, rad * 2.2);
    halo.addColorStop(0, rgb(c1, 0.5 * (1 + f.kick * 0.5), 0.5));
    halo.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = halo;
    c.fillRect(0, 0, w, hy);
    c.globalCompositeOperation = "source-over";
    // ground
    c.fillStyle = rgb(c3, 0.08);
    c.fillRect(0, hy, w, h - hy);
    c.globalCompositeOperation = "lighter";
    const hg = c.createLinearGradient(0, hy - 6, 0, hy + h * 0.2);
    hg.addColorStop(0, rgb(c2, 0.6, 0.6));
    hg.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = hg;
    c.fillRect(0, hy - 6, w, h * 0.2);
    // grid
    const boost = 1 + f.kick * 1.0;
    c.lineWidth = Math.max(1, u / 400) * boost;
    const rows = 14;
    const off = (f.time * 1.0) % 1;
    for (let i = 0; i < rows; i++) {
      const z = (i + off) / rows;
      const y = hy + Math.pow(z, 2.3) * (h - hy);
      c.strokeStyle = this.css(0.2 + z * 0.3, (0.25 + z * 0.75) * L.intensity);
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
    for (let j = -14; j <= 14; j++) {
      c.strokeStyle = this.css(0.2 + (j + 14) / 60, 0.6 * L.intensity);
      c.beginPath();
      c.moveTo(w / 2 + j * w * 0.008, hy);
      c.lineTo(w / 2 + j * w * 0.12 * L.scale, h);
      c.stroke();
    }
  }

  private blobs(f: FrameState) {
    const c = this.sctx,
      { w, h } = this;
    const L = f.look;
    c.globalCompositeOperation = "source-over";
    c.fillStyle = "#000";
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = "lighter";
    const u = Math.min(w, h);
    const t = f.time * 0.6;
    for (let i = 0; i < 9; i++) {
      const x = w / 2 + Math.sin(t * (0.5 + 0.13 * i) + i * 2.1) * 0.65 * u * (w / h > 1 ? 1.4 : 1) / L.scale;
      const y = h / 2 + Math.cos(t * (0.43 + 0.11 * i) + i * 1.7) * 0.4 * u / L.scale;
      const r = u * (0.2 + 0.05 * Math.sin(i * 1.9 + t) + 0.09 * f.bass) * (1 + f.kick * 0.15);
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, this.css(i * 0.11 + t * 0.05, 0.95 * L.intensity));
      g.addColorStop(0.45, this.css(i * 0.11 + t * 0.05 + 0.1, 0.55 * L.intensity));
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  private starfield(f: FrameState) {
    const c = this.sctx,
      { w, h } = this;
    const L = f.look;
    this.fade(0.28);
    c.globalCompositeOperation = "lighter";
    const cx = w / 2,
      cy = h / 2;
    const focal = Math.max(w, h) * 0.55 / L.scale;
    const adv = f.dts * (0.12 + f.bass * 0.25 + f.kick * 0.1);
    const u = Math.min(w, h);
    c.lineCap = "round";
    for (const s of this.stars) {
      s.z -= adv;
      if (s.z <= 0.02) {
        this.resetStar(s, false);
        continue;
      }
      const x = cx + (s.x / s.z) * focal * 0.5;
      const y = cy + (s.y / s.z) * focal * 0.5;
      if (x < -50 || x > w + 50 || y < -50 || y > h + 50) {
        this.resetStar(s, false);
        continue;
      }
      const near = 1 - s.z;
      c.strokeStyle = this.css(s.c + f.time * 0.02, Math.min(1, 0.2 + near) * L.intensity);
      c.lineWidth = (0.6 + near * 3.2) * (u / 500) * (1 + f.high * 0.5);
      if (!Number.isNaN(s.px)) {
        c.beginPath();
        c.moveTo(s.px, s.py);
        c.lineTo(x, y);
        c.stroke();
      } else {
        c.fillStyle = "#fff";
        c.fillRect(x, y, 1, 1);
      }
      s.px = x;
      s.py = y;
    }
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, u * 0.5);
    g.addColorStop(0, this.css(0.2, 0.08 + f.bass * 0.08));
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }

  private waves(f: FrameState) {
    const c = this.sctx,
      { w, h } = this;
    const L = f.look;
    this.fade(0.32);
    c.globalCompositeOperation = "lighter";
    const u = Math.min(w, h);
    const n = 14;
    const step = Math.max(3, Math.floor(w / 140));
    c.lineJoin = "round";
    for (let i = 0; i < n; i++) {
      const fi = i / (n - 1);
      const y0 = h / 2 + (fi - 0.5) * 1.15 * u;
      c.beginPath();
      for (let x = 0; x <= w + step; x += step) {
        const ux = ((x - w / 2) / u) * L.scale;
        let wv =
          Math.sin(ux * (3 + fi * 4) + f.time * (1 + fi * 1.5)) * 0.08 * (0.3 + f.bass * 1.2) +
          Math.sin(ux * 9 - f.time * 1.7 + fi * 6) * 0.04 * (0.3 + f.mid) +
          Math.sin(ux * 23 + f.time * 2 + fi * 3) * 0.015 * (0.2 + f.high);
        wv *= 1.3 - Math.abs(ux) * 0.5;
        const y = y0 - wv * u;
        if (x === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.strokeStyle = this.css(fi + f.time * 0.05, 0.9 * L.intensity);
      c.lineWidth = (1.5 + f.kick * 2) * (u / 500);
      c.stroke();
    }
  }

  private lasers(f: FrameState) {
    const c = this.sctx,
      { w, h } = this;
    const L = f.look;
    this.fade(0.25);
    c.globalCompositeOperation = "lighter";
    const u = Math.min(w, h);
    const len = Math.hypot(w, h) * 1.2;
    c.lineCap = "round";
    for (let i = 0; i < 10; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const ox = w / 2 + (i / 9 - 0.5) * 1.9 * u;
      const oy = h / 2 + 0.62 * u * dir;
      const ang = Math.sin(f.time * 0.7 + i * 1.3) * 0.8 + Math.sin(f.beat * TAU + i) * 0.25 * f.kick;
      const ex = ox + Math.sin(ang) * len;
      const ey = oy - Math.cos(ang) * len * dir;
      const flick = 0.55 + 0.45 * (fract(f.beat * 2 + i * 0.13) > 0.5 ? 1 : 0);
      const a = (0.8 + f.kick * 0.8) * L.intensity;
      c.strokeStyle = this.css(i * 0.1 + f.time * 0.04, 0.08 * a);
      c.lineWidth = u * 0.07;
      c.beginPath();
      c.moveTo(ox, oy);
      c.lineTo(ex, ey);
      c.stroke();
      c.strokeStyle = this.css(i * 0.1 + f.time * 0.04, Math.min(1, 0.9 * flick * a));
      c.lineWidth = Math.max(1.5, u / 220);
      c.beginPath();
      c.moveTo(ox, oy);
      c.lineTo(ex, ey);
      c.stroke();
    }
    const g = c.createLinearGradient(0, h, 0, h * 0.6);
    g.addColorStop(0, this.css(0.2, 0.2 * (0.5 + f.bass)));
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, h * 0.6, w, h * 0.4);
  }

  // ---------------------------------------------------------------- post / composite
  private compose(f: FrameState) {
    const L = f.look;
    const { w, h } = this;
    const ctx = this.ctx;
    const mc = this.mctx;
    const cx = w / 2,
      cy = h / 2;

    // 1) kaleidoscope / pixelate -> mid
    mc.globalCompositeOperation = "source-over";
    mc.imageSmoothingEnabled = true;
    let src: HTMLCanvasElement = this.scn;
    if (L.symmetry >= 2) {
      const n = L.symmetry;
      const seg = TAU / n;
      const R = Math.hypot(w, h) / 2 + 4;
      mc.fillStyle = "#000";
      mc.fillRect(0, 0, w, h);
      for (let i = 0; i < n; i++) {
        mc.save();
        mc.translate(cx, cy);
        mc.rotate((i + (i % 2)) * seg + f.time * 0.05);
        if (i % 2) mc.scale(1, -1);
        mc.beginPath();
        mc.moveTo(0, 0);
        mc.arc(0, 0, R, 0, seg + 0.01);
        mc.closePath();
        mc.clip();
        mc.drawImage(this.scn, -cx, -cy);
        mc.restore();
      }
      src = this.mid;
    }
    const pixAmt = Math.max(L.pixel, f.trans * 0.8);
    if (pixAmt > 0.01) {
      const cells = Math.round(900 + (26 - 900) * Math.pow(pixAmt, 0.7));
      const pw = Math.max(8, Math.round((cells * w) / h)),
        ph = Math.max(8, cells);
      const pwc = Math.min(pw, w),
        phc = Math.min(ph, h);
      this.pix.width = pwc;
      this.pix.height = phc;
      this.pctx.drawImage(src, 0, 0, pwc, phc);
      const target = src === this.mid ? this.tmp : this.mid;
      const tc = target.getContext("2d")!;
      tc.imageSmoothingEnabled = false;
      tc.drawImage(this.pix, 0, 0, w, h);
      src = target;
    }

    // 2) draw to screen, with optional RGB split
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    const sh = (L.rgb * 0.012 * (1 + f.kick * 2) + f.trans * 0.03) * w;
    if (sh > 0.6) {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      const chans: [string, number][] = [
        ["#ff0000", -sh],
        ["#00ff00", 0],
        ["#0000ff", sh],
      ];
      const tcv = src === this.tmp ? this.mid : this.tmp;
      const t2 = tcv.getContext("2d")!;
      for (const [col, dx] of chans) {
        t2.globalCompositeOperation = "source-over";
        t2.drawImage(src, 0, 0);
        t2.globalCompositeOperation = "multiply";
        t2.fillStyle = col;
        t2.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "lighter";
        ctx.drawImage(tcv, dx, 0);
      }
      ctx.globalCompositeOperation = "source-over";
    } else {
      ctx.drawImage(src, 0, 0);
    }

    // 3) bloom
    if (L.bloom > 0.02) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = Math.min(1, L.bloom * 0.75 * (1 + f.kick * 0.4));
      if (this.canFilter) {
        const c2 = ctx as unknown as { filter: string };
        c2.filter = `blur(${Math.max(3, Math.round(w / 90))}px)`;
        ctx.drawImage(src, 0, 0);
        c2.filter = "none";
      } else {
        // cheap fake glow: scale down & up
        const gw = Math.max(8, w >> 4),
          gh = Math.max(8, h >> 4);
        this.pix.width = gw;
        this.pix.height = gh;
        this.pctx.drawImage(src, 0, 0, gw, gh);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(this.pix, 0, 0, w, h);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }

    // 4) glitch slices
    const gl = L.glitch + f.trans;
    if (gl > 0.02) {
      const n = Math.round(gl * 8);
      for (let i = 0; i < n; i++) {
        if (Math.random() > gl * 0.8 + 0.1) continue;
        const y = Math.floor(Math.random() * h);
        const hh = Math.max(2, Math.floor(h * (0.01 + Math.random() * 0.06)));
        const dx = (Math.random() - 0.5) * w * 0.25 * Math.min(1, gl) * (0.4 + f.kick);
        ctx.drawImage(this.canvas, 0, y, w, hh, dx, y, w, hh);
      }
      ctx.fillStyle = `rgba(0,0,0,${0.08 * L.glitch})`;
      for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    }

    // 5) title text
    const tcnv = makeTextCanvas(L.text);
    if (tcnv) {
      const tw = Math.min(h * 1.5 * (1 + 0.04 * f.kick), w * 0.92);
      const th = tw / 4;
      const col = L.colors[0];
      ctx.save();
      ctx.shadowColor = `rgba(${(col[0] * 255) | 0},${(col[1] * 255) | 0},${(col[2] * 255) | 0},${0.7 + f.kick * 0.3})`;
      ctx.shadowBlur = h * 0.04 * (1 + f.kick);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(tcnv, cx - tw / 2, cy - th / 2, tw, th);
      ctx.drawImage(tcnv, cx - tw / 2, cy - th / 2, tw, th);
      ctx.restore();
    }

    // 6) strobe / flash / vignette / blackout
    const fl = Math.min(1, L.strobe * f.kick * 0.55 + f.flash * 0.9 + f.trans * 0.25);
    if (fl > 0.01) {
      ctx.fillStyle = `rgba(255,255,255,${fl})`;
      ctx.fillRect(0, 0, w, h);
    }
    const vg = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.35, cx, cy, Math.hypot(w, h) * 0.62);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.5)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    if (f.black > 0.005) {
      ctx.fillStyle = `rgba(0,0,0,${f.black})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  dispose() {
    /* nothing to release */
  }
}
