// Core data model for the VJ engine: scenes, palettes, "Look" (everything a visual is made of)

export type RGB = [number, number, number];

export type SceneId =
  | "tunnel"
  | "plasma"
  | "fractal"
  | "ripples"
  | "synthwave"
  | "blobs"
  | "voronoi"
  | "starfield"
  | "waves"
  | "lasers";

export interface SceneInfo {
  id: SceneId;
  name: string;
  emoji: string;
  palette: string;
  speed: number;
  scale: number;
  bloom: number;
}

export const SCENES: SceneInfo[] = [
  { id: "tunnel", name: "Hyper Tunnel", emoji: "🌀", palette: "cyberpunk", speed: 1.2, scale: 1, bloom: 0.6 },
  { id: "plasma", name: "Liquid Plasma", emoji: "🔥", palette: "fire", speed: 1, scale: 1, bloom: 0.35 },
  { id: "fractal", name: "Fractal Julia", emoji: "🔮", palette: "galaxy", speed: 0.9, scale: 1, bloom: 0.5 },
  { id: "ripples", name: "Sonar Ripples", emoji: "💧", palette: "ocean", speed: 1, scale: 1, bloom: 0.5 },
  { id: "synthwave", name: "Synthwave Grid", emoji: "🌅", palette: "sunset", speed: 1, scale: 1, bloom: 0.6 },
  { id: "blobs", name: "Lava Blobs", emoji: "🫠", palette: "candy", speed: 0.8, scale: 1, bloom: 0.3 },
  { id: "voronoi", name: "Crystal Cells", emoji: "💎", palette: "ice", speed: 0.9, scale: 1, bloom: 0.5 },
  { id: "starfield", name: "Star Warp", emoji: "✨", palette: "galaxy", speed: 1.3, scale: 1, bloom: 0.5 },
  { id: "waves", name: "Neon Waves", emoji: "🌊", palette: "neon", speed: 1, scale: 1, bloom: 0.7 },
  { id: "lasers", name: "Laser Show", emoji: "🔦", palette: "toxic", speed: 1, scale: 1, bloom: 0.7 },
];

export const SCENE_INDEX: Record<SceneId, number> = SCENES.reduce(
  (acc, s, i) => ({ ...acc, [s.id]: i }),
  {} as Record<SceneId, number>
);

export const sceneInfo = (id: SceneId) => SCENES[SCENE_INDEX[id]];

export const PALETTES: Record<string, RGB[]> = {
  cyberpunk: [[1, 0.1, 0.7], [0.1, 0.9, 1], [0.55, 0.2, 1]],
  fire: [[1, 0.12, 0.05], [1, 0.55, 0.05], [1, 0.9, 0.25]],
  ocean: [[0.05, 0.3, 1], [0.05, 0.85, 0.95], [0.1, 0.95, 0.65]],
  sunset: [[1, 0.2, 0.55], [1, 0.6, 0.1], [0.5, 0.15, 0.95]],
  neon: [[1, 0.1, 0.8], [0.15, 1, 0.6], [0.2, 0.5, 1]],
  toxic: [[0.35, 1, 0.1], [0.65, 0.1, 1], [0.1, 1, 0.7]],
  ice: [[0.55, 0.9, 1], [0.2, 0.45, 1], [0.95, 0.98, 1]],
  forest: [[0.1, 0.7, 0.2], [0.7, 0.95, 0.2], [0.05, 0.45, 0.35]],
  galaxy: [[0.45, 0.2, 1], [0.1, 0.5, 1], [1, 0.3, 0.8]],
  rainbow: [[1, 0.15, 0.2], [0.25, 1, 0.3], [0.25, 0.35, 1]],
  pastel: [[1, 0.7, 0.85], [0.7, 0.85, 1], [0.75, 1, 0.85]],
  mono: [[1, 1, 1], [0.5, 0.5, 0.58], [0.15, 0.15, 0.22]],
  diwali: [[1, 0.55, 0.05], [1, 0.8, 0.15], [1, 0.1, 0.5]],
  christmas: [[1, 0.1, 0.1], [0.1, 0.85, 0.25], [1, 0.95, 0.9]],
  royal: [[0.45, 0.15, 0.95], [1, 0.8, 0.2], [0.15, 0.2, 0.7]],
  candy: [[1, 0.35, 0.7], [1, 0.75, 0.2], [0.5, 0.35, 1]],
  gold: [[1, 0.8, 0.2], [1, 0.5, 0.1], [1, 0.95, 0.65]],
};

export interface Look {
  scene: SceneId;
  colors: RGB[]; // exactly 3
  speed: number;
  intensity: number;
  scale: number;
  symmetry: number; // 0 = off, else number of kaleidoscope segments
  warp: number;
  glitch: number;
  rgb: number;
  bloom: number;
  pixel: number;
  strobe: number;
  react: number;
  text: string;
}

export const NUMERIC_KEYS = [
  "speed",
  "intensity",
  "scale",
  "warp",
  "glitch",
  "rgb",
  "bloom",
  "pixel",
  "strobe",
  "react",
] as const;
export type NumericKey = (typeof NUMERIC_KEYS)[number];

export const LIMITS: Record<NumericKey | "symmetry", [number, number]> = {
  speed: [0.1, 4],
  intensity: [0.3, 2],
  scale: [0.35, 2.8],
  symmetry: [0, 16],
  warp: [0, 1],
  glitch: [0, 1],
  rgb: [0, 1],
  bloom: [0, 1.2],
  pixel: [0, 1],
  strobe: [0, 1],
  react: [0, 2],
};

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function baseLook(scene: SceneId, palette?: string, text = ""): Look {
  const info = sceneInfo(scene);
  return {
    scene,
    colors: PALETTES[palette ?? info.palette].map((c) => [...c] as RGB),
    speed: info.speed,
    intensity: 1,
    scale: info.scale,
    symmetry: 0,
    warp: 0,
    glitch: 0,
    rgb: 0,
    bloom: info.bloom,
    pixel: 0,
    strobe: 0,
    react: 1,
    text,
  };
}

export function cloneLook(l: Look): Look {
  return { ...l, colors: l.colors.map((c) => [...c] as RGB) };
}

export function sanitize(l: Look): Look {
  const out = cloneLook(l);
  for (const k of NUMERIC_KEYS) out[k] = clamp(out[k], LIMITS[k][0], LIMITS[k][1]);
  out.symmetry = Math.round(clamp(out.symmetry, 0, 16));
  if (out.symmetry === 1) out.symmetry = 0;
  return out;
}

// ---------- color helpers ----------
export function hsl2rgb(h: number, s: number, l: number): RGB {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [r + m, g + m, b + m];
}

export function rgb2hsl([r, g, b]: RGB): [number, number, number] {
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0,
    s = 0;
  const d = max - min;
  if (d > 1e-6) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return [(h + 360) % 360, s, l];
}

export const rgbToHex = ([r, g, b]: RGB) =>
  "#" +
  [r, g, b]
    .map((v) =>
      Math.round(clamp(v, 0, 1) * 255)
        .toString(16)
        .padStart(2, "0")
    )
    .join("");

export const hexToRgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export const gradientCss = (colors: RGB[]) =>
  `linear-gradient(90deg, ${colors.map((c) => rgbToHex(c)).join(", ")})`;

// ---------- per-frame state handed to renderers ----------
export interface FrameState {
  look: Look;
  time: number; // speed-scaled clock (seconds)
  dt: number; // raw delta
  dts: number; // speed-scaled delta
  beat: number; // 0..1 beat phase
  kick: number; // 0..1.5 beat pulse (already scaled by reactivity)
  bass: number;
  mid: number;
  high: number;
  level: number;
  trans: number; // scene-change transition 1 -> 0
  flash: number; // manual flash 1 -> 0
  black: number; // blackout 0..1
}

export interface Renderer {
  kind: "gpu" | "cpu";
  info: string;
  lost: boolean;
  resize(cw: number, ch: number, quality: number): void;
  render(f: FrameState): void;
  dispose(): void;
}

// ---------- built-in pad presets ----------
export interface Preset {
  name: string;
  look: Look;
}

function preset(name: string, scene: SceneId, palette: string, patch: Partial<Look> = {}): Preset {
  return { name, look: { ...baseLook(scene, palette), ...patch } };
}

export const DEFAULT_PADS: Preset[] = [
  preset("Neon Tunnel", "tunnel", "cyberpunk", { glitch: 0.2, bloom: 0.8, rgb: 0.3 }),
  preset("Fire Mandala", "plasma", "fire", { symmetry: 6, bloom: 0.6, warp: 0.3 }),
  preset("Synth Sunset", "synthwave", "sunset", { bloom: 0.7 }),
  preset("Star Warp", "starfield", "galaxy", { speed: 1.8, bloom: 0.6 }),
  preset("Laser Rave", "lasers", "toxic", { strobe: 0.4, bloom: 0.9, react: 1.5 }),
  preset("Crystal Ice", "voronoi", "ice", { bloom: 0.6, symmetry: 8 }),
  preset("Lava Lamp", "blobs", "candy", { speed: 0.7, warp: 0.2 }),
  preset("Julia Gold", "fractal", "gold", { symmetry: 8, bloom: 0.7, speed: 0.8 }),
];
