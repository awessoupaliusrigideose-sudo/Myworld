import {
  Download,
  Droplets,
  Flame,
  Gamepad2,
  Home,
  Menu,
  Minus,
  MousePointer2,
  Mountain,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  Save,
  Scan,
  Settings,
  Sun,
  Trees,
  UserPlus,
  Waves,
  PawPrint,
  Sprout,
  Compass,
} from 'lucide-react';
import { CreatorTool } from '../types/world';

interface WorldHUDProps {
  worldName: string;
  year: number;
  season: string;
  population: number;
  villageCount: number;
  civCount: number;
  speed: number;
  tool: CreatorTool;
  brushSize: number;
  panelOpen: boolean;
  saving: boolean;
  lastSavedText: string | null;
  controlledCitizenName: string | null;
  onSetSpeed: (s: number) => void;
  onSetTool: (t: CreatorTool) => void;
  onSetBrushSize: (size: number) => void;
  onSave: () => void;
  onExport: () => void;
  onTogglePanel: () => void;
  onOpenSettings: () => void;
  onReturnMenu: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetCam: () => void;
  onReleaseControl: () => void;
}

const TOOL_ITEMS: { id: CreatorTool; label: string; icon: typeof MousePointer2; group: 'mode' | 'terrain' | 'spawn' }[] = [
  { id: 'inspect', label: 'Observer', icon: MousePointer2, group: 'mode' },
  { id: 'control', label: 'Incarner', icon: Gamepad2, group: 'mode' },
  { id: 'brush_ocean', label: 'Océan', icon: Waves, group: 'terrain' },
  { id: 'brush_plains', label: 'Plaine', icon: Sprout, group: 'terrain' },
  { id: 'brush_forest', label: 'Forêt', icon: Trees, group: 'terrain' },
  { id: 'brush_desert', label: 'Désert', icon: Sun, group: 'terrain' },
  { id: 'brush_mountain', label: 'Montagne', icon: Mountain, group: 'terrain' },
  { id: 'brush_river', label: 'Rivière', icon: Droplets, group: 'terrain' },
  { id: 'brush_swamp', label: 'Marais', icon: Compass, group: 'terrain' },
  { id: 'brush_volcano', label: 'Volcan', icon: Flame, group: 'terrain' },
  { id: 'spawn_citizen', label: 'Habitant', icon: UserPlus, group: 'spawn' },
  { id: 'spawn_animal', label: 'Animal', icon: PawPrint, group: 'spawn' },
  { id: 'spawn_village', label: 'Village', icon: Home, group: 'spawn' },
];

export function WorldHUD({
  worldName,
  year,
  season,
  population,
  villageCount,
  civCount,
  speed,
  tool,
  brushSize,
  panelOpen,
  saving,
  lastSavedText,
  controlledCitizenName,
  onSetSpeed,
  onSetTool,
  onSetBrushSize,
  onSave,
  onExport,
  onTogglePanel,
  onOpenSettings,
  onReturnMenu,
  onZoomIn,
  onZoomOut,
  onResetCam,
  onReleaseControl,
}: WorldHUDProps) {
  return (
    <>
      {/* Top World Clock & Management Bar */}
      <header className="pointer-events-auto absolute top-0 left-0 right-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[#f3ede0]/12 bg-[#0b1118]/88 px-3 backdrop-blur-md sm:px-5">
        {/* Zone 1: Menu + World Title */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            onClick={onReturnMenu}
            aria-label="Menu principal"
            title="Menu principal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#f3ede0]/75 transition-colors hover:bg-[#f3ede0]/10 hover:text-[#f3ede0]"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="truncate font-display text-sm font-semibold text-[#f8f3e8] sm:text-base">
              {worldName}
            </div>
            <div className="hidden items-center gap-1.5 text-[11px] text-[#f3ede0]/55 font-mono-tabular md:flex">
              <span>{population} hab.</span>
              <span>·</span>
              <span>{villageCount} villages</span>
              <span>·</span>
              <span>{civCount} civ.</span>
            </div>
          </div>
        </div>

        {/* Zone 2: World Clock Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden items-center gap-1.5 text-xs text-[#f3ede0]/85 font-mono-tabular sm:flex mr-1">
            <span className="text-[#d99b38] font-semibold">An {year}</span>
            <span className="text-[#f3ede0]/40">·</span>
            <span className="text-[#f3ede0]/75">{season}</span>
          </div>

          <div className="flex items-center gap-0.5 rounded-lg bg-[#131d29] p-0.5 border border-[#f3ede0]/10">
            <button
              onClick={() => onSetSpeed(speed === 0 ? 1 : 0)}
              aria-label={speed === 0 ? 'Reprendre' : 'Pause'}
              className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                speed === 0 ? 'bg-[#d99b38] text-[#0b1118]' : 'text-[#f3ede0]/80 hover:text-[#f3ede0]'
              }`}
            >
              {speed === 0 ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            {[1, 2, 5, 20].map((mult) => (
              <button
                key={mult}
                onClick={() => onSetSpeed(mult)}
                className={`h-8 rounded-md px-2 font-mono-tabular text-[11px] font-medium transition-colors whitespace-nowrap ${
                  speed === mult
                    ? 'bg-[#d99b38]/90 text-[#0b1118]'
                    : 'text-[#f3ede0]/70 hover:text-[#f3ede0]'
                }`}
              >
                {mult}×
              </button>
            ))}
          </div>
        </div>

        {/* Zone 3: Save, Settings, Inspector toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onSave}
            disabled={saving}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[#f3ede0]/15 bg-[#121b26] px-3 text-xs font-medium text-[#f3ede0] transition-colors hover:border-[#d99b38]/60 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5 text-[#d99b38]" />
            <span className="hidden sm:inline">{saving ? 'Sauvegarde...' : lastSavedText ?? 'Sauvegarder'}</span>
          </button>

          <button
            onClick={onExport}
            aria-label="Exporter sauvegarde JSON"
            title="Télécharger une sauvegarde locale (.json)"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#f3ede0]/75 transition-colors hover:bg-[#f3ede0]/10 hover:text-[#f3ede0]"
          >
            <Download className="h-4 w-4" />
          </button>

          <button
            onClick={onOpenSettings}
            aria-label="Paramètres"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#f3ede0]/75 transition-colors hover:bg-[#f3ede0]/10 hover:text-[#f3ede0]"
          >
            <Settings className="h-4 w-4" />
          </button>

          <button
            onClick={onTogglePanel}
            aria-label={panelOpen ? 'Masquer le panneau' : 'Afficher le panneau'}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#f3ede0]/85 transition-colors hover:bg-[#f3ede0]/10"
          >
            {panelOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Active possessed citizen banner */}
      {controlledCitizenName && (
        <div className="pointer-events-auto absolute top-16 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-[#57cc99]/40 bg-[#0d1920]/90 px-4 py-2 text-xs text-[#f3ede0] backdrop-blur-md">
          <span>
            Contrôle direct : <strong className="text-[#78e0b2]">{controlledCitizenName}</strong> · ZQSD / flèches ou clic
          </span>
          <button
            onClick={onReleaseControl}
            className="rounded px-2 py-1 text-[11px] font-medium text-[#f3ede0]/80 hover:bg-[#f3ede0]/15 whitespace-nowrap"
          >
            Relâcher
          </button>
        </div>
      )}

      {/* Zoom Controls (bottom left on desktop) */}
      <div className="pointer-events-auto absolute bottom-20 left-3 z-20 flex flex-col gap-1 rounded-lg border border-[#f3ede0]/12 bg-[#0b1118]/86 p-1 backdrop-blur-md sm:bottom-24 sm:left-4">
        <button
          onClick={onZoomIn}
          aria-label="Zoom avant"
          className="flex h-8 w-8 items-center justify-center rounded text-[#f3ede0]/80 hover:bg-[#f3ede0]/10 hover:text-[#f3ede0]"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          onClick={onZoomOut}
          aria-label="Zoom arrière"
          className="flex h-8 w-8 items-center justify-center rounded text-[#f3ede0]/80 hover:bg-[#f3ede0]/10 hover:text-[#f3ede0]"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          onClick={onResetCam}
          aria-label="Recentrer la carte"
          className="flex h-8 w-8 items-center justify-center rounded text-[#f3ede0]/80 hover:bg-[#f3ede0]/10 hover:text-[#f3ede0]"
        >
          <Scan className="h-4 w-4" />
        </button>
      </div>

      {/* Bottom Creator Toolbar */}
      <div className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-2 rounded-xl border border-[#f3ede0]/15 bg-[#0b1118]/90 px-2.5 py-2 backdrop-blur-md">
        <div className="atlas-scroll flex items-center gap-1 overflow-x-auto">
          {TOOL_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const active = tool === item.id;
            const showDivider = idx > 0 && TOOL_ITEMS[idx - 1].group !== item.group;
            return (
              <div key={item.id} className="flex items-center gap-1 shrink-0">
                {showDivider && <div className="mx-1 h-7 w-px bg-[#f3ede0]/12" />}
                <button
                  onClick={() => onSetTool(item.id)}
                  title={item.label}
                  className={`flex h-11 min-w-[54px] flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-[10px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#d99b38] text-[#0b1118]'
                      : 'text-[#f3ede0]/75 hover:bg-[#f3ede0]/10 hover:text-[#f3ede0]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              </div>
            );
          })}
        </div>

        {tool.startsWith('brush_') && (
          <div className="hidden items-center gap-1 border-l border-[#f3ede0]/12 pl-2.5 sm:flex shrink-0">
            <span className="text-[10px] text-[#f3ede0]/55 mr-1">Taille</span>
            {[1, 2, 3, 4].map((s) => (
              <button
                key={s}
                onClick={() => onSetBrushSize(s)}
                className={`h-7 w-7 rounded font-mono-tabular text-xs font-medium transition-colors ${
                  brushSize === s
                    ? 'bg-[#f3ede0] text-[#0b1118]'
                    : 'bg-[#15202e] text-[#f3ede0]/70 hover:text-[#f3ede0]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
