// Renders the on-screen title (e.g. "ANNUAL DAY 2026") into a 4:1 canvas used by both renderers.

let cache: { text: string; canvas: HTMLCanvasElement | null } = { text: "\u0000", canvas: null };

export function makeTextCanvas(text: string): HTMLCanvasElement | null {
  if (cache.text === text) return cache.canvas;
  const t = text.trim();
  if (!t) {
    cache = { text, canvas: null };
    return null;
  }
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const family = "'Arial Black', Impact, 'Helvetica Neue', Arial, sans-serif";
  const words = t.toUpperCase();
  // fit on one line, or two lines if long
  let size = 170;
  ctx.font = `900 ${size}px ${family}`;
  const maxW = 960;
  const w = ctx.measureText(words).width;
  ctx.fillStyle = "#fff";
  if (w <= maxW || !words.includes(" ")) {
    size = Math.min(size, (size * maxW) / Math.max(w, 1));
    ctx.font = `900 ${size}px ${family}`;
    ctx.fillText(words, 512, 134);
  } else {
    const parts = words.split(" ");
    let best = 1;
    let bestDiff = Infinity;
    for (let i = 1; i < parts.length; i++) {
      const d = Math.abs(parts.slice(0, i).join(" ").length - parts.slice(i).join(" ").length);
      if (d < bestDiff) {
        bestDiff = d;
        best = i;
      }
    }
    const l1 = parts.slice(0, best).join(" ");
    const l2 = parts.slice(best).join(" ");
    ctx.font = `900 100px ${family}`;
    const wm = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width);
    size = Math.min(110, (100 * maxW) / Math.max(wm, 1));
    ctx.font = `900 ${size}px ${family}`;
    ctx.fillText(l1, 512, 128 - size * 0.52);
    ctx.fillText(l2, 512, 128 + size * 0.52);
  }
  cache = { text, canvas: c };
  return c;
}
