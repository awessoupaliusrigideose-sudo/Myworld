import { useEffect, useMemo, useRef, useState } from 'react';
import { Dices, X } from 'lucide-react';
import { BiomeType, WorldArchetype, WorldConfig } from '../types/world';
import { generateMapTiles } from '../simulation/mapGenerator';

interface NewWorldModalProps {
  onClose: () => void;
  onCreate: (config: WorldConfig) => void;
}

const BIOME_PREVIEW_COLORS: Record<BiomeType, string> = {
  deep_ocean: '#13304d',
  ocean: '#1c4d78',
  coast: '#d2bc8c',
  plains: '#6b9d50',
  forest: '#336b38',
  desert: '#d9b875',
  mountain: '#6e7378',
  snow_peak: '#e6edf2',
  river: '#3b95c4',
  lake: '#2a79a8',
  swamp: '#485e46',
  volcano: '#c94c26',
};

const WORLD_NAME_SUGGESTIONS = [
  'Aurelia Prima', 'Terres d’Oria', 'Archipel de Solis', 'Valdor le Vaste', 'Brumes Anciennes', 'Nouveau Zénith',
];

export function NewWorldModal({ onClose, onCreate }: NewWorldModalProps) {
  const [name, setName] = useState(WORLD_NAME_SUGGESTIONS[0]);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 999999) + 1);
  const [archetype, setArchetype] = useState<WorldArchetype>('continents');
  const [sizeKey, setSizeKey] = useState<'small' | 'medium' | 'large'>('medium');
  const [climateBalance, setClimateBalance] = useState<WorldConfig['climateBalance']>('balanced');
  const [initialPopulation, setInitialPopulation] = useState(20);
  const [volcanoCount, setVolcanoCount] = useState(2);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const dims = useMemo(() => {
    if (sizeKey === 'small') return { width: 48, height: 34 };
    if (sizeKey === 'large') return { width: 76, height: 52 };
    return { width: 62, height: 42 };
  }, [sizeKey]);

  // Live procedural minimap preview
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const tiles = generateMapTiles({
      name,
      seed,
      archetype,
      width: dims.width,
      height: dims.height,
      initialPopulation,
      climateBalance,
      volcanoCount,
    });
    canvas.width = dims.width;
    canvas.height = dims.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    for (const t of tiles) {
      ctx.fillStyle = BIOME_PREVIEW_COLORS[t.biome];
      ctx.fillRect(t.x, t.y, 1, 1);
    }
  }, [seed, archetype, dims, climateBalance, volcanoCount, initialPopulation, name]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreate({
      name: name.trim() || 'Terre Première',
      seed: Math.max(1, Math.min(2147483647, Math.floor(seed))),
      archetype,
      width: dims.width,
      height: dims.height,
      initialPopulation,
      climateBalance,
      volcanoCount,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060a0f]/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-3xl overflow-hidden rounded-xl border border-[#f3ede0]/15 bg-[#101822] text-[#f3ede0]">
        <div className="flex items-center justify-between border-b border-[#f3ede0]/10 px-6 py-4">
          <h2 className="font-display text-lg font-semibold tracking-wide text-[#f8f3e8]">
            Créer un nouveau monde
          </h2>
          <button
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-lg p-2 text-[#f3ede0]/60 transition-colors hover:bg-[#f3ede0]/10 hover:text-[#f3ede0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-6 p-6 md:grid-cols-[1.15fr_1fr]">
          {/* Controls */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#f3ede0]/70">
                Nom du monde
              </label>
              <input
                type="text"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#f3ede0]/15 bg-[#0b1118] px-3.5 py-2.5 text-sm text-[#f8f3e8] outline-none transition-colors focus:border-[#d99b38]"
              />
            </div>

            <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
              <div>
                <label className="block text-xs font-medium text-[#f3ede0]/70">
                  Graine procédurale
                </label>
                <input
                  type="number"
                  min={1}
                  max={2147483647}
                  value={seed}
                  onChange={(e) => setSeed(Number(e.target.value) || 1)}
                  className="mt-1.5 w-full rounded-lg border border-[#f3ede0]/15 bg-[#0b1118] px-3.5 py-2.5 font-mono-tabular text-sm text-[#f8f3e8] outline-none focus:border-[#d99b38]"
                />
              </div>
              <button
                type="button"
                onClick={() => setSeed(Math.floor(Math.random() * 999999) + 1)}
                className="flex h-[42px] items-center gap-1.5 rounded-lg border border-[#f3ede0]/15 bg-[#15202e] px-3.5 text-xs font-medium text-[#f3ede0] transition-colors hover:border-[#d99b38]/60 whitespace-nowrap"
              >
                <Dices className="h-4 w-4 text-[#d99b38]" />
                Aléatoire
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#f3ede0]/70">
                Relief principal
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-lg bg-[#0b1118] p-1 sm:grid-cols-4">
                {(
                  [
                    ['continents', 'Continents'],
                    ['archipelago', 'Archipel'],
                    ['pangaea', 'Pangée'],
                    ['oceanic', 'Océanique'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setArchetype(val)}
                    className={`rounded-md px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      archetype === val
                        ? 'bg-[#d99b38] text-[#0b1118]'
                        : 'text-[#f3ede0]/70 hover:text-[#f3ede0]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#f3ede0]/70">
                  Taille de carte
                </label>
                <select
                  value={sizeKey}
                  onChange={(e) => setSizeKey(e.target.value as 'small' | 'medium' | 'large')}
                  className="mt-1.5 w-full rounded-lg border border-[#f3ede0]/15 bg-[#0b1118] px-3 py-2 text-xs text-[#f8f3e8] outline-none focus:border-[#d99b38]"
                >
                  <option value="small">Compacte (48×34)</option>
                  <option value="medium">Standard (62×42)</option>
                  <option value="large">Vaste (76×52)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#f3ede0]/70">
                  Climat dominant
                </label>
                <select
                  value={climateBalance}
                  onChange={(e) => setClimateBalance(e.target.value as WorldConfig['climateBalance'])}
                  className="mt-1.5 w-full rounded-lg border border-[#f3ede0]/15 bg-[#0b1118] px-3 py-2 text-xs text-[#f8f3e8] outline-none focus:border-[#d99b38]"
                >
                  <option value="balanced">Équilibré</option>
                  <option value="lush">Humide et boisé</option>
                  <option value="warm">Chaud et aride</option>
                  <option value="cold">Froid et boréal</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-1">
              <div>
                <div className="flex justify-between text-xs text-[#f3ede0]/70">
                  <span>Habitants initiaux</span>
                  <span className="font-mono-tabular text-[#f8f3e8]">{initialPopulation}</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={44}
                  step={2}
                  value={initialPopulation}
                  onChange={(e) => setInitialPopulation(Number(e.target.value))}
                  className="mt-2 w-full accent-[#d99b38]"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-[#f3ede0]/70">
                  <span>Volcans</span>
                  <span className="font-mono-tabular text-[#f8f3e8]">{volcanoCount}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={1}
                  value={volcanoCount}
                  onChange={(e) => setVolcanoCount(Number(e.target.value))}
                  className="mt-2 w-full accent-[#d99b38]"
                />
              </div>
            </div>
          </div>

          {/* Live pixel map preview */}
          <div className="flex flex-col justify-between gap-4">
            <div>
              <div className="mb-2 flex items-center justify-between text-xs text-[#f3ede0]/60">
                <span>Aperçu de la carte</span>
                <span className="font-mono-tabular">
                  {dims.width}×{dims.height}
                </span>
              </div>
              <div className="overflow-hidden rounded-lg border border-[#f3ede0]/15 bg-[#0b1118] aspect-[4/3]">
                <canvas
                  ref={canvasRef}
                  className="h-full w-full object-cover"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#f3ede0]/55">
                <span>Océans</span>
                <span>·</span>
                <span>Plaines</span>
                <span>·</span>
                <span>Forêts</span>
                <span>·</span>
                <span>Déserts</span>
                <span>·</span>
                <span>Rivières</span>
                <span>·</span>
                <span>Volcans</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-[#f3ede0]/10 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-4 py-2.5 text-xs font-medium text-[#f3ede0]/75 transition-colors hover:bg-[#f3ede0]/10 hover:text-[#f3ede0]"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#d99b38] px-5 py-2.5 text-xs font-semibold text-[#0b1118] transition-colors hover:bg-[#e7ad4f] whitespace-nowrap"
              >
                Engendrer ce monde
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
