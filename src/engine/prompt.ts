// Local natural-language -> visual interpreter. No network, no model download:
// a keyword/intent engine tuned for VJ vocabulary, with a deterministic "vibe" fallback
// so that ANY sentence produces a unique, repeatable visual.

import {
  Look,
  PALETTES,
  RGB,
  SCENES,
  SceneId,
  baseLook,
  clamp,
  cloneLook,
  hsl2rgb,
  rgb2hsl,
  sanitize,
  sceneInfo,
} from "./params";

export type Action =
  | "random"
  | "next"
  | "prev"
  | "blackout"
  | "blackout-off"
  | "flash"
  | "autopilot-on"
  | "autopilot-off"
  | "help"
  | "reset";

export interface Interpretation {
  look?: Look;
  bpm?: number;
  action?: Action;
  autoBars?: number;
  reply: string;
  tags: string[];
}

const SCENE_WORDS: Record<SceneId, RegExp> = {
  tunnel: /\b(tunnel|wormhole|vortex|corridor|portal|hallway|pipe|hyperloop)\b/g,
  plasma: /\b(plasma|flames?|fire|aurora|smoke|nebula|clouds?|marble|liquid|fluid|flow)\b/g,
  fractal: /\b(fractals?|julia|mandelbrot|sacred|infinite|recursive)\b/g,
  ripples: /\b(ripples?|rings?|sonar|radar|water|drops?|concentric|circles?)\b/g,
  synthwave: /\b(synth\w*|retro\w*|outrun|vapor\w*|80'?s|eighties|sunset|sunrise|grid|terrain|miami|horizon|city|neon city)\b/g,
  blobs: /\b(blobs?|metaballs?|lava|orbs?|bubbles?|lamp|amoeba|organic)\b/g,
  voronoi: /\b(voronoi|crystals?|cells?|mosaic|shatter\w*|glass|stained|diamonds?|ice|geometric|facets?)\b/g,
  starfield: /\b(stars?|starfield|space|galaxy|galaxies|cosmos|cosmic|universe|hyperspace|warp speed|astro\w*|planets?)\b/g,
  waves: /\b(waves?|sine|ocean|sea|equali[sz]er|spectrum|bars?|oscillo\w*|lines?|ribbons?)\b/g,
  lasers: /\b(lasers?|beams?|light ?show|spotlights?|searchlights?|rave|concert|club|disco|stage)\b/g,
};

const COLOR_WORDS: [RegExp, RGB][] = [
  [/\b(red|crimson|scarlet|ruby|blood)\b/g, [1, 0.1, 0.15]],
  [/\b(orange|amber|tangerine|saffron)\b/g, [1, 0.5, 0.05]],
  [/\b(yellow|gold|golden|lemon)\b/g, [1, 0.85, 0.1]],
  [/\b(lime|chartreuse)\b/g, [0.6, 1, 0.1]],
  [/\b(green|emerald|jade|matrix)\b/g, [0.1, 1, 0.35]],
  [/\b(teal|turquoise|aqua|mint)\b/g, [0.05, 0.9, 0.75]],
  [/\b(cyan)\b/g, [0.05, 0.9, 1]],
  [/\b(blue|azure|cobalt|navy|sapphire)\b/g, [0.1, 0.3, 1]],
  [/\b(indigo)\b/g, [0.3, 0.15, 0.9]],
  [/\b(purple|violet|lavender|amethyst)\b/g, [0.6, 0.15, 1]],
  [/\b(magenta|fuchsia)\b/g, [1, 0.1, 0.8]],
  [/\b(pink|rose|blush)\b/g, [1, 0.3, 0.6]],
  [/\b(white|silver|platinum)\b/g, [1, 1, 1]],
  [/\b(brown|bronze|copper)\b/g, [0.8, 0.4, 0.15]],
];

const PALETTE_WORDS: [RegExp, string][] = [
  [/\b(fire|inferno|ember)\b/g, "fire"],
  [/\b(ocean|sea|underwater|aqua ?marine)\b/g, "ocean"],
  [/\b(sunset|sunrise|dusk)\b/g, "sunset"],
  [/\b(neon)\b/g, "neon"],
  [/\b(toxic|radioactive|acid)\b/g, "toxic"],
  [/\b(ice|icy|frozen|arctic|winter)\b/g, "ice"],
  [/\b(forest|jungle|nature)\b/g, "forest"],
  [/\b(galaxy|cosmic|nebula|space)\b/g, "galaxy"],
  [/\b(cyberpunk|vaporwave|synthwave|retrowave)\b/g, "cyberpunk"],
  [/\b(rainbow|holi|party|festive|celebration|carnival|colou?rful)\b/g, "rainbow"],
  [/\b(pastel|soft colou?rs)\b/g, "pastel"],
  [/\b(mono|monochrome|black and white|grayscale|greyscale|b&w)\b/g, "mono"],
  [/\b(diwali|deepavali|festival of lights)\b/g, "diwali"],
  [/\b(christmas|xmas)\b/g, "christmas"],
  [/\b(royal|regal|luxury|premium)\b/g, "royal"],
  [/\b(candy|bubblegum)\b/g, "candy"],
];

type FeatureKey = "glitch" | "rgb" | "bloom" | "pixel" | "strobe" | "warp" | "react" | "symmetry";
interface Feature {
  key: FeatureKey;
  label: string;
  re: string; // regex source (no \b)
  on: number;
  step: number;
}
const FEATURES: Feature[] = [
  { key: "glitch", label: "glitch", re: "glitch\\w*|corrupt\\w*|vhs|static|broken", on: 0.6, step: 0.3 },
  { key: "rgb", label: "chromatic split", re: "chromatic|aberration|rgb(?: split)?|prism", on: 0.7, step: 0.3 },
  { key: "bloom", label: "glow", re: "glow\\w*|bloom|neon|radiant|luminous|ethereal|dreamy", on: 0.85, step: 0.3 },
  { key: "pixel", label: "pixelate", re: "pixel\\w*|8-?bit|blocky", on: 0.5, step: 0.25 },
  { key: "strobe", label: "strobe", re: "strobe|strobing|flicker\\w*|flashing|flashy", on: 0.6, step: 0.3 },
  {
    key: "warp",
    label: "warp",
    re: "warp(?!\\s*speed)\\w*|wavy|swirl\\w*|melt\\w*|twist\\w*|trippy|psychedelic|wobbl\\w*|acid|distort\\w*",
    on: 0.6,
    step: 0.3,
  },
  { key: "react", label: "beat reactivity", re: "reactiv\\w*|react\\w*|pulse|pulsing|pulsat\\w*|bounc\\w*|beat|bass|thump\\w*|punch\\w*", on: 1.5, step: 0.4 },
  { key: "symmetry", label: "kaleidoscope", re: "kaleidoscop\\w*|mandala|symmetr\\w*|mirror\\w*|snowflake", on: 6, step: 2 },
];

const ZERO = "no|without|remove|disable|stop|kill|zero|ditch|hide|turn off|switch off|drop the";
const SOFT_NEG = "less|reduce|lower|fewer|decrease|tone down|minus";
const POS = "more|add|extra|increase|boost|stronger|higher|heavier|maximum|max|crank|crank up|turn up";

const hashStr = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function makePalette(list: RGB[]): RGB[] {
  const uniq: RGB[] = [];
  for (const c of list) if (!uniq.some((u) => Math.abs(u[0] - c[0]) + Math.abs(u[1] - c[1]) + Math.abs(u[2] - c[2]) < 0.15)) uniq.push(c);
  if (uniq.length >= 3) return uniq.slice(0, 3).map((c) => [...c] as RGB);
  if (uniq.length === 2) {
    return [uniq[0], uniq[1], mix(uniq[0], [1, 1, 1], 0.45)].map((c) => [...c] as RGB);
  }
  const [h, s, l] = rgb2hsl(uniq[0]);
  const sat = Math.max(0.6, s);
  return [uniq[0], hsl2rgb(h + 35, sat, Math.min(0.7, l + 0.05)), hsl2rgb(h - 35, sat, Math.max(0.35, l - 0.08))].map((c) => [...c] as RGB);
}

function findColors(s: string): RGB[] | null {
  // explicit color words win ("neon tunnel, purple and cyan" -> purple + cyan)
  const hits: { idx: number; col: RGB }[] = [];
  for (const [re, col] of COLOR_WORDS) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s))) hits.push({ idx: m.index, col });
  }
  if (hits.length) {
    hits.sort((a, b) => a.idx - b.idx);
    return makePalette(hits.map((h) => h.col));
  }
  // otherwise a named mood palette
  let first: { idx: number; name: string } | null = null;
  for (const [re, name] of PALETTE_WORDS) {
    re.lastIndex = 0;
    const m = re.exec(s);
    if (m && (!first || m.index < first.idx)) first = { idx: m.index, name };
  }
  return first ? PALETTES[first.name].map((c) => [...c] as RGB) : null;
}

function countMatches(re: RegExp, s: string) {
  re.lastIndex = 0;
  let n = 0;
  while (re.exec(s)) n++;
  re.lastIndex = 0;
  return n;
}

function pickScene(s: string): SceneId | null {
  let best: SceneId | null = null;
  let bestScore = 0;
  for (const sc of SCENES) {
    const n = countMatches(SCENE_WORDS[sc.id], s);
    if (n > bestScore) {
      bestScore = n;
      best = sc.id;
    }
  }
  return best;
}

export function paletteName(colors: RGB[]): string {
  return colors
    .map((c) => {
      const [h, sat, l] = rgb2hsl(c);
      if (sat < 0.2) return l > 0.7 ? "white" : "grey";
      if (h < 15 || h >= 345) return "red";
      if (h < 40) return "orange";
      if (h < 70) return "yellow";
      if (h < 160) return "green";
      if (h < 200) return "cyan";
      if (h < 255) return "blue";
      if (h < 290) return "purple";
      if (h < 330) return "magenta";
      return "pink";
    })
    .filter((n, i, a) => a.indexOf(n) === i)
    .join(" · ");
}

export const HELP_TEXT =
  "I turn any sentence into visuals — GPU shaders if you have one, CPU otherwise. Try:\n" +
  "• “neon tunnel, fast, purple and cyan, glitchy”\n" +
  "• “fire plasma kaleidoscope 8 slow”\n" +
  "• “starfield warp 140 bpm” · “laser rave green strobe”\n" +
  "• Put a title in quotes: crystal ice \"ANNUAL DAY 2026\"\n" +
  "• Tweak live: “more glitch”, “make it slower”, “no strobe”, “zoom out”, “add glow”\n" +
  "• Commands: random · next · prev · blackout · flash · autopilot on/off · every 8 bars · reset · no text";

export function randomLook(base: Look, keepPalette = Math.random() < 0.5): Look {
  const others = SCENES.filter((s) => s.id !== base.scene);
  const sc = others[Math.floor(Math.random() * others.length)];
  const names = Object.keys(PALETTES);
  const pal = names[Math.floor(Math.random() * names.length)];
  const l = baseLook(sc.id, pal, base.text);
  if (keepPalette) l.colors = base.colors.map((c) => [...c] as RGB);
  const r = Math.random;
  l.speed = clamp(sc.speed * (0.7 + r() * 1.1), 0.3, 3);
  l.symmetry = r() < 0.4 ? [4, 6, 8, 10, 12][Math.floor(r() * 5)] : 0;
  l.glitch = r() < 0.3 ? 0.2 + r() * 0.4 : 0;
  l.warp = r() < 0.35 ? 0.2 + r() * 0.5 : 0;
  l.rgb = r() < 0.3 ? 0.3 + r() * 0.4 : 0;
  l.strobe = r() < 0.15 ? 0.3 : 0;
  l.bloom = clamp(sc.bloom + r() * 0.4, 0, 1);
  l.scale = clamp(0.8 + r() * 0.6, 0.5, 2);
  return sanitize(l);
}

function diffTags(before: Look, after: Look, fresh: boolean): string[] {
  const t: string[] = [];
  const dd = (a: number, b: number) => Math.abs(a - b) > 0.02;
  if (fresh || before.scene !== after.scene) t.push(sceneInfo(after.scene).name);
  if (fresh || before.colors.some((c, i) => c.some((v, j) => Math.abs(v - after.colors[i][j]) > 0.02)))
    t.push(paletteName(after.colors));
  if (dd(before.speed, after.speed)) t.push(after.speed > before.speed ? `faster ×${after.speed.toFixed(1)}` : `slower ×${after.speed.toFixed(1)}`);
  if (dd(before.intensity, after.intensity)) t.push(after.intensity > before.intensity ? "brighter" : "dimmer");
  if (dd(before.scale, after.scale)) t.push(after.scale > before.scale ? "zoom out" : "zoom in");
  const pct = (v: number) => Math.round(v * 100) + "%";
  if (dd(before.glitch, after.glitch)) t.push(`glitch ${pct(after.glitch)}`);
  if (dd(before.rgb, after.rgb)) t.push(`chromatic ${pct(after.rgb)}`);
  if (dd(before.bloom, after.bloom)) t.push(`glow ${pct(after.bloom)}`);
  if (dd(before.pixel, after.pixel)) t.push(`pixel ${pct(after.pixel)}`);
  if (dd(before.strobe, after.strobe)) t.push(`strobe ${pct(after.strobe)}`);
  if (dd(before.warp, after.warp)) t.push(`warp ${pct(after.warp)}`);
  if (dd(before.react, after.react)) t.push(`beat reactivity ${pct(after.react)}`);
  if (before.symmetry !== after.symmetry) t.push(after.symmetry ? `${after.symmetry}-fold kaleidoscope` : "kaleidoscope off");
  if (before.text !== after.text) t.push(after.text ? `title “${after.text}”` : "title cleared");
  return t;
}

const TIPS = [
  "Say “more glitch” or “make it slower” to tweak live.",
  "Add a title in quotes, e.g. \"WELCOME 2026\".",
  "Press the pads (1–8) to jump between saved looks.",
  "Say “autopilot every 8 bars” and I'll keep the visuals changing by myself.",
  "Say “128 bpm” to lock the pulse to your track.",
  "Connect audio (mic / system / file) and everything reacts to the beat.",
];

export function interpret(raw: string, cur: Look): Interpretation {
  const original = raw.trim();
  let s = " " + original.toLowerCase() + " ";
  const before = cloneLook(cur);

  // ---- title text
  let text: string | undefined;
  const q = original.match(/["“”]([^"“”]{1,60})["“”]/);
  if (q) {
    text = q[1].trim();
    s = s.replace(q[0].toLowerCase(), " ");
  } else {
    const m = original.match(/\b(?:text|title|caption|banner|say|write)\s*[:=]\s*(.{1,60})$/i);
    if (m) {
      text = m[1].trim();
      s = s.replace(m[0].toLowerCase(), " ");
    }
  }
  if (text === undefined && /\b(no|clear|remove|hide|delete|without)\s+(the\s+)?(text|title|caption|banner|words)\b/.test(s)) text = "";

  const t = s.trim();

  // ---- commands
  if (/^(help|\?|what can you do|commands|how does this work)\b/.test(t)) return { action: "help", reply: HELP_TEXT, tags: [] };
  if (/^(blackout|black out|fade to black|go dark|kill the lights|lights off)\b/.test(t))
    return { action: "blackout", reply: "Blackout toggled. (B)", tags: [] };
  if (/^(lights on|resume|unblack|bring it back|un-?blackout)\b/.test(t))
    return { action: "blackout-off", reply: "Lights are back on.", tags: [] };
  if (/^(next|skip|next scene)$/.test(t)) return { action: "next", reply: "Next scene.", tags: [] };
  if (/^(prev|previous|back|last scene)$/.test(t)) return { action: "prev", reply: "Previous scene.", tags: [] };
  if (/^(flash|drop|boom|hit|bang)$/.test(t)) return { action: "flash", reply: "💥 Flash!", tags: [] };
  if (/^(reset|default|start over|clear all)$/.test(t)) return { action: "reset", reply: "Reset to a clean default look.", tags: [] };
  if (/\b(autopilot|auto[- ]?vj|auto mode|auto[- ]?mix|auto[- ]?pilot)\b/.test(t)) {
    const off = /\b(off|stop|disable|manual|cancel)\b/.test(t);
    const bars = t.match(/every\s+(\d+)\s*(bars?|beats?)/);
    let n: number | undefined;
    if (bars) n = bars[2].startsWith("beat") ? Math.max(1, Math.round(+bars[1] / 4)) : +bars[1];
    return off
      ? { action: "autopilot-off", reply: "Autopilot off — you're in control.", tags: [] }
      : { action: "autopilot-on", autoBars: n, reply: `Autopilot on — new visuals every ${n ?? 8} bars.`, tags: [`every ${n ?? 8} bars`] };
  }
  if (/^(random|surprise( me)?|shuffle|anything|you choose|something|whatever|wow me)\b/.test(t))
    return { action: "random", reply: "Rolled the dice 🎲", tags: [] };

  // ---- bpm
  let bpm: number | undefined;
  const bm = s.match(/(\d{2,3})\s*bpm/) || s.match(/\bbpm\s*(?:of|at|to|=|:)?\s*(\d{2,3})/);
  if (bm) {
    bpm = clamp(+bm[1], 60, 200);
    s = s.replace(bm[0], " ");
  }

  // ---- understand the request
  const sceneHit = pickScene(s);
  const colors = findColors(s);
  const intens = /\b(very|super|extremely|ultra|insanely|really|max|maximum|crazy)\b/.test(s) ? 1.5 : 1;
  const fast = /\b(fast|faster|quick|quickly|rapid|hyper|frantic|speed(?:ed)? up|insane|energetic|upbeat|high energy|furious|more speed)\b/.test(s);
  const slow = /\b(slow|slower|calm|chill|relaxed?|ambient|gentle|lazy|peaceful|mellow|smooth|slow motion|less speed)\b/.test(s);
  const bright = /\b(bright|brighter|vivid|blinding|intense|powerful|bold|saturated|loud)\b/.test(s);
  const dim = /\b(dark|darker|dim|moody|subtle|minimal|faint|quiet|low light)\b/.test(s);
  const zin = /\b(zoom(?:ed)? in|closer|close up|macro|huge|giant|big|large|bigger)\b/.test(s);
  const zout = /\b(zoom(?:ed)? out|wide|tiny|small|dense|detailed|detail|more detail|smaller|many)\b/.test(s);

  // feature analysis
  const feat: Partial<Record<FeatureKey, number>> = {};
  for (const F of FEATURES) {
    const zero = new RegExp(`\\b(?:${ZERO})\\s+(?:the\\s+|any\\s+)?(?:${F.re})|\\b(?:${F.re})\\s+(?:off|zero|none)\\b`).test(s);
    const soft = new RegExp(`\\b(?:${SOFT_NEG})\\s+(?:the\\s+|of\\s+)?(?:${F.re})`).test(s);
    const pos = new RegExp(`\\b(?:${POS})\\s+(?:the\\s+|of\\s+|a\\s+)?(?:${F.re})`).test(s);
    const hit = new RegExp(`\\b(?:${F.re})`).test(s);
    if (zero) feat[F.key] = 0;
    else if (soft) feat[F.key] = -F.step;
    else if (pos) feat[F.key] = 1e6 + F.step; // marker: relative increase
    else if (hit) feat[F.key] = -1e6 - F.on; // marker: set absolute
  }
  // kaleidoscope segment count
  let symN: number | undefined;
  const sm1 = s.match(/(\d{1,2})[\s-]*(?:fold|way|sided|segments?|sides|mirrors?|petals?|slices?|symmetry|facets?)/);
  const sm2 = s.match(/(?:symmetry|kaleidoscope|segments?|mirrors?)\s*(?:of|x|:|=)?\s*(\d{1,2})\b/);
  if (sm1) symN = +sm1[1];
  else if (sm2) symN = +sm2[1];
  if (symN !== undefined && feat.symmetry !== 0) feat.symmetry = -1e6 - symN;
  if (/\bmandala\b/.test(s) && symN === undefined && feat.symmetry !== undefined && feat.symmetry < -1e5) feat.symmetry = -1e6 - 8;

  const anyFeature = Object.keys(feat).length > 0;
  const anyMod = fast || slow || bright || dim || zin || zout;
  const recognized = !!sceneHit || !!colors || anyFeature || anyMod;

  let look: Look;
  let fresh = false;
  let vibe = false;

  if (sceneHit) {
    look = baseLook(sceneHit, undefined, cur.text);
    fresh = true;
  } else if (recognized) {
    look = cloneLook(cur);
  } else if (text !== undefined || bpm !== undefined) {
    look = cloneLook(cur);
  } else {
    // vibe mode: deterministic look from the words themselves
    vibe = true;
    fresh = true;
    const h = hashStr(t);
    const sc = SCENES[h % SCENES.length];
    const hue = (h >> 3) % 360;
    look = baseLook(sc.id, undefined, cur.text);
    look.colors = [hsl2rgb(hue, 1, 0.55), hsl2rgb(hue + 50 + ((h >> 5) % 60), 1, 0.58), hsl2rgb(hue + 180, 0.9, 0.6)];
    look.speed = 0.7 + (((h >> 7) % 100) / 100) * 1.3;
    look.symmetry = h % 3 === 0 ? [4, 6, 8][(h >> 9) % 3] : 0;
    look.glitch = (h >> 11) % 4 === 0 ? 0.4 : 0;
    look.warp = (h >> 13) % 3 === 0 ? 0.4 : 0;
    look.bloom = 0.5 + (((h >> 15) % 50) / 100);
  }

  // colors
  if (colors) look.colors = colors;

  // numeric modifiers (relative to the base)
  if (fast) look.speed *= Math.pow(1.6, intens);
  if (slow) look.speed *= Math.pow(0.5, intens);
  if (bright) look.intensity *= 1.25 * (intens > 1 ? 1.15 : 1);
  if (dim) look.intensity *= 0.7;
  if (zin) look.scale *= 0.7;
  if (zout) look.scale *= 1.45;

  // features
  for (const F of FEATURES) {
    const v = feat[F.key];
    if (v === undefined) continue;
    const cur2 = look[F.key];
    if (F.key === "warp" && v <= -1e5 && sceneHit === "starfield" && !/trippy|swirl|melt|twist|wavy|psychedelic/.test(s)) continue;
    if (v >= 1e5) {
      const step = v - 1e6;
      look[F.key] = F.key === "symmetry" && cur2 === 0 ? F.on : cur2 + step * intens;
    } else if (v <= -1e5) {
      const on = -(v + 1e6);
      look[F.key] = F.key === "symmetry" || F.key === "react" ? on : Math.max(cur2, on) * (intens > 1 ? 1.25 : 1);
    } else if (v < 0) {
      look[F.key] = Math.max(0, cur2 + v);
    } else {
      look[F.key] = v;
    }
  }
  // glitchy implies a little chromatic split, strobe implies punchy reactivity
  if (feat.glitch !== undefined && feat.glitch > 0 && feat.rgb === undefined && fresh) look.rgb = Math.max(look.rgb, 0.25);

  if (text !== undefined) look.text = text;
  look = sanitize(look);

  const baseline = fresh ? baseLook(look.scene, undefined, cur.text) : before;
  const tags = diffTags(baseline, look, fresh);
  if (bpm) tags.push(`${bpm} BPM`);

  // ---- reply
  const tip = TIPS[hashStr(original + Date.now().toString().slice(-3)) % TIPS.length];
  let reply: string;
  if (vibe) {
    reply = `I couldn't spot VJ keywords, so I turned the vibe of “${original}” into a unique look: ${sceneInfo(look.scene).name}. ${tip}`;
  } else if (fresh) {
    reply = `Loaded ${sceneInfo(look.scene).name}. ${tip}`;
  } else if (tags.length) {
    reply = `Updated the current visual live. ${tip}`;
  } else {
    reply = `I kept the visual as is. Try naming a scene (tunnel, plasma, fractal, ripples, synthwave, blobs, crystal, starfield, waves, lasers) or a tweak (faster, glow, glitch…).`;
  }
  if (text !== undefined && !sceneHit && !recognized && bpm === undefined) {
    reply = text ? `Title set to “${text}”.` : "Title cleared.";
  } else if (bpm !== undefined && !sceneHit && !recognized && text === undefined) {
    reply = `Clock locked to ${bpm} BPM.`;
  }
  return { look, bpm, reply, tags };
}

export const EXAMPLE_PROMPTS = [
  "neon tunnel, fast, purple and cyan, glitchy",
  "fire plasma kaleidoscope 8 slow",
  "synthwave sunset retro grid, pink and orange",
  "starfield warp 140 bpm",
  "laser rave green and magenta, strobe",
  "crystal ice voronoi \"ANNUAL DAY 2026\"",
  "calm ocean ripples, teal, dreamy glow",
  "lava lamp blobs, candy colors, slow",
  "golden mandala fractal, royal, 12 fold",
  "diwali sparkle, golden waves, very bright",
];
