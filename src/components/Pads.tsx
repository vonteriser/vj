import { Preset, gradientCss, sceneInfo } from "../engine/params";

interface Props {
  pads: Preset[];
  activeScene: string;
  onTrigger: (i: number) => void;
  onSave: (i: number) => void;
  onReset: () => void;
}

export function Pads({ pads, onTrigger, onSave, onReset }: Props) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
      <div className="mb-2.5 flex items-center justify-between">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
          Look pads <span className="font-normal normal-case text-white/30">— keys 1-8 · 💾 stores the current look</span>
        </div>
        <button onClick={onReset} className="text-[11px] text-white/40 hover:text-white/80">
          reset pads
        </button>
      </div>
      <div className="grid grid-cols-4 gap-2 lg:grid-cols-8">
        {pads.map((p, i) => (
          <div key={i} className="group relative">
            <button
              onClick={() => onTrigger(i)}
              className="relative block h-20 w-full overflow-hidden rounded-xl border border-white/10 text-left transition hover:scale-[1.03] hover:border-white/40 active:scale-95"
              style={{ background: gradientCss(p.look.colors.map((c) => c.map((v) => v * 0.6) as [number, number, number])) }}
            >
              <span className="absolute left-2 top-1.5 rounded bg-black/50 px-1.5 text-[10px] font-bold">{i + 1}</span>
              <span className="absolute right-2 top-1 text-lg">{sceneInfo(p.look.scene).emoji}</span>
              <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/80 to-transparent px-2 pb-1.5 pt-4 text-[10px] font-semibold">
                {p.look.text || p.name}
              </span>
            </button>
            <button
              onClick={() => onSave(i)}
              title="Save current look to this pad"
              className="absolute -right-1 -top-1 hidden h-6 w-6 place-items-center rounded-full bg-fuchsia-500 text-[11px] shadow-lg group-hover:grid"
            >
              💾
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
