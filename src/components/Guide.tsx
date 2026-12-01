function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <h3 className="mb-2 text-sm font-extrabold text-white">{title}</h3>
      <div className="space-y-1.5 text-[13px] leading-relaxed text-white/70">{children}</div>
    </section>
  );
}

const Kbd = ({ children }: { children: React.ReactNode }) => (
  <kbd className="rounded-md border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-white">{children}</kbd>
);

const Code = ({ children }: { children: React.ReactNode }) => (
  <code className="rounded bg-black/50 px-1.5 py-0.5 font-mono text-[12px] text-fuchsia-200">{children}</code>
);

export function Guide({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="pop my-6 w-full max-w-4xl rounded-2xl border border-white/10 bg-[#0c0c14] p-5 shadow-2xl sm:p-7"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black tracking-tight">
              PromptVJ <span className="bg-gradient-to-r from-fuchsia-400 to-cyan-300 bg-clip-text text-transparent">Show Guide</span>
            </h2>
            <p className="mt-1 text-sm text-white/55">Everything you need to run live visuals at your annual function.</p>
          </div>
          <button onClick={onClose} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm font-bold hover:bg-white/20">
            ✕ Close
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <Section title="1 · Quick start (30 seconds)">
            <p>
              Type what you want in the chat — e.g. <Code>neon tunnel, fast, purple and cyan, glitchy</Code> — and press Enter. The visual changes
              instantly. Keep talking to tweak it: <Code>more glitch</Code>, <Code>slower</Code>, <Code>add glow</Code>, <Code>zoom out</Code>.
            </p>
            <p>Not sure what to say? Tap a suggestion chip or <b>🎲 Surprise me</b>. Any sentence works — even unusual ones create a unique look.</p>
          </Section>

          <Section title="2 · Put it on the big screen">
            <p>
              <b>Single screen:</b> press <Kbd>F</Kbd> or <b>⛶ Go Live</b> for fullscreen (chat hides, hotkeys still work).
            </p>
            <p>
              <b>Projector / LED wall (recommended):</b> connect it via HDMI (extend display), click <b>📽 Projector window</b>, drag the new window onto the
              projector, then double-click it or press <Kbd>F</Kbd>. You keep control on your laptop; the audience only sees clean visuals.
            </p>
          </Section>

          <Section title="3 · Make it react to music">
            <p>
              <b>🎧 Audio</b> menu (top right): microphone / line-in (DJ mixer), system or tab audio (Chrome/Edge – tick “share audio”), or load an MP3 and
              play it right here.
            </p>
            <p>No audio? Set the tempo with <b>TAP TEMPO</b> or type <Code>128 bpm</Code> and visuals pulse on that clock.</p>
          </Section>

          <Section title="4 · GPU vs CPU">
            <p>
              <b>Auto</b> uses your graphics card (WebGL shaders) when a real GPU is present, otherwise a full CPU renderer (Canvas2D + per-pixel JavaScript).
              Switch manually with the <b>Auto / GPU / CPU</b> switch.
            </p>
            <p>
              If it stutters: lower <b>Render quality</b>, reduce Glow, or switch to CPU on weak machines. The CPU/GPU choice also applies to the projector window.
            </p>
          </Section>

          <Section title="Prompt cheat-sheet">
            <p>
              <b>Scenes:</b> tunnel · plasma/fire · fractal/julia · ripples/rings · synthwave/retro grid · blobs/lava lamp · crystal/voronoi · starfield/space ·
              waves/ocean · lasers/rave
            </p>
            <p>
              <b>Colors:</b> red, orange, gold, green, teal, cyan, blue, purple, magenta, pink, white… or moods: fire, ocean, sunset, neon, toxic, ice, galaxy,
              cyberpunk, rainbow, pastel, diwali, christmas, royal, candy
            </p>
            <p>
              <b>Style:</b> fast · slow · calm · bright · dark · glitchy · glow · chromatic · pixel · strobe · warp/trippy · kaleidoscope <Code>8 fold</Code> ·
              zoom in/out · beat reactive
            </p>
            <p>
              <b>Title text:</b> put it in quotes — <Code>"WELCOME TO ANNUAL DAY 2026"</Code> · remove with <Code>no text</Code>
            </p>
            <p>
              <b>Tweaks:</b> <Code>more glitch</Code> <Code>less strobe</Code> <Code>no warp</Code> <Code>make it faster</Code>
            </p>
            <p>
              <b>Commands:</b> <Code>random</Code> <Code>next</Code> <Code>prev</Code> <Code>flash</Code> <Code>blackout</Code> <Code>reset</Code>{" "}
              <Code>autopilot every 8 bars</Code> <Code>autopilot off</Code> <Code>help</Code>
            </p>
          </Section>

          <Section title="Hotkeys (when not typing)">
            <p>
              <Kbd>1</Kbd>–<Kbd>8</Kbd> trigger look pads · <Kbd>Space</Kbd> flash · <Kbd>B</Kbd> blackout · <Kbd>R</Kbd> random · <Kbd>N</Kbd>/<Kbd>P</Kbd> next/prev scene ·{" "}
              <Kbd>F</Kbd> fullscreen · <Kbd>/</Kbd> focus the chat
            </p>
            <p>
              <b>Look pads:</b> hover a pad and click 💾 to store whatever is on screen — they're saved in your browser, so they're there next time. Or press
              <b> 💾 Save to pad</b> under any chat reply.
            </p>
            <p>
              <b>Autopilot:</b> picks a fresh visual every N bars (4 beats per bar) so you can leave it running during dinner or intervals.
            </p>
          </Section>

          <Section title="Show-day checklist">
            <ul className="list-inside list-disc space-y-1">
              <li>Laptop with Chrome or Edge (latest), charger plugged in, power mode = High performance.</li>
              <li>HDMI/USB-C cable to projector; Windows <Kbd>Win</Kbd>+<Kbd>P</Kbd> → Extend (Mac: Displays → Extended).</li>
              <li>Disable notifications / sleep. Allow pop-ups for the page. Test mic/audio capture beforehand.</li>
              <li>Prepare 8 pads + titles (speaker names, “Thank you!”) during rehearsal.</li>
              <li>Use <b>⏺ Record</b> to save a .webm of the performance, <b>📸</b> for stills.</li>
              <li>Everything runs offline — no internet, accounts, or servers needed once the page is open.</li>
            </ul>
          </Section>

          <Section title="Troubleshooting">
            <ul className="list-inside list-disc space-y-1">
              <li>Black screen / WebGL error → choose <b>CPU</b> mode; update graphics drivers.</li>
              <li>Projector window doesn't open → allow pop-ups. If opened as a local file and it doesn't sync, serve the folder (<Code>npx serve dist</Code>).</li>
              <li>No reaction to music → check the 🎧 menu shows a source and the bars move; raise “Beat reactivity”.</li>
              <li>Low FPS → lower Render quality, turn off Glow/Chromatic, close other tabs.</li>
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}
