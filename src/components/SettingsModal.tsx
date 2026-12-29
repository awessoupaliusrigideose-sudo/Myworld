import { useState } from 'react';
import { Download, HardDrive, X } from 'lucide-react';
import { GameSettings } from '../types/world';
import { downloadAllLocalBackupsJson, getOfflineStorageStats } from '../services/worldStorage';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);
  const stats = getOfflineStorageStats();

  const toggle = (key: keyof GameSettings) => {
    onChange({ ...settings, [key]: !settings[key] });
  };

  const handlePrepareOffline = async () => {
    if (!('serviceWorker' in navigator)) {
      setCacheNotice('Ce navigateur ne prend pas en charge la mise en cache hors ligne.');
      return;
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        setCacheNotice('Données du jeu mises en cache. Vous pouvez jouer hors ligne.');
      } else {
        setCacheNotice('Activation du cache hors ligne en cours. Rechargez la page si besoin.');
      }
    } catch {
      setCacheNotice('Impossible d’actualiser le cache hors ligne pour le moment.');
    }
  };

  const handleExport = () => {
    const count = downloadAllLocalBackupsJson();
    setCacheNotice(
      count > 0
        ? `${count} sauvegarde(s) téléchargée(s) en fichier JSON.`
        : 'Aucune sauvegarde locale disponible.'
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060a0f]/80 p-4 backdrop-blur-sm">
      <div className="max-h-[88vh] w-full max-w-md overflow-y-auto atlas-scroll rounded-xl border border-[#f3ede0]/15 bg-[#101822] text-[#f3ede0]">
        <div className="flex items-center justify-between border-b border-[#f3ede0]/10 px-6 py-4">
          <h2 className="font-display text-lg font-semibold text-[#f8f3e8]">Paramètres</h2>
          <button
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-lg p-2 text-[#f3ede0]/60 transition-colors hover:bg-[#f3ede0]/10 hover:text-[#f3ede0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <p className="text-xs font-medium text-[#f3ede0]/55">Affichage et carte</p>
          {(
            [
              ['showBorders', 'Frontières des civilisations'],
              ['showLabels', 'Noms des villages'],
              ['showClouds', 'Ombres de nuages'],
              ['showGrid', 'Grille cartographique'],
              ['autoSave', 'Sauvegarde automatique périodique'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex cursor-pointer items-center justify-between py-1">
              <span className="text-sm text-[#f3ede0]/85">{label}</span>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(settings[key])}
                onClick={() => toggle(key)}
                className={`relative h-6 w-11 rounded-full transition-colors ${
                  settings[key] ? 'bg-[#d99b38]' : 'bg-[#263242]'
                }`}
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-full bg-[#f8f3e8] transition-transform ${
                    settings[key] ? 'left-6' : 'left-1'
                  }`}
                />
              </button>
            </label>
          ))}

          <div className="border-t border-[#f3ede0]/10 pt-4">
            <p className="mb-3 text-xs font-medium text-[#f3ede0]/55">Audio</p>
            <label className="flex cursor-pointer items-center justify-between py-1">
              <span className="text-sm text-[#f3ede0]/85">Effets sonores</span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.sfxEnabled}
                onClick={() => toggle('sfxEnabled')}
                className={`relative h-6 w-11 rounded-full transition-colors ${
                  settings.sfxEnabled ? 'bg-[#d99b38]' : 'bg-[#263242]'
                }`}
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-full bg-[#f8f3e8] transition-transform ${
                    settings.sfxEnabled ? 'left-6' : 'left-1'
                  }`}
                />
              </button>
            </label>

            <div className="mt-3">
              <div className="flex justify-between text-xs text-[#f3ede0]/70">
                <span>Volume</span>
                <span className="font-mono-tabular">{Math.round(settings.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(e) => onChange({ ...settings, sfxVolume: Number(e.target.value) })}
                className="mt-2 w-full accent-[#d99b38]"
              />
            </div>
          </div>

          <div className="border-t border-[#f3ede0]/10 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[#d99b38]">Hors ligne et sauvegardes</p>
              <span className="font-mono-tabular text-[11px] text-[#f3ede0]/55">
                {stats.worldCount} monde(s) · {stats.approxKb} Ko
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handlePrepareOffline()}
                className="flex items-center gap-1.5 rounded-lg border border-[#f3ede0]/15 bg-[#131d29] px-3 py-2 text-xs font-medium text-[#f3ede0] hover:border-[#d99b38]/60"
              >
                <HardDrive className="h-3.5 w-3.5 text-[#d99b38]" />
                Préparer hors ligne
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="flex items-center gap-1.5 rounded-lg border border-[#f3ede0]/15 bg-[#131d29] px-3 py-2 text-xs font-medium text-[#f3ede0] hover:border-[#d99b38]/60"
              >
                <Download className="h-3.5 w-3.5 text-[#d99b38]" />
                Exporter (.json)
              </button>
              <PWAInstallButton compact />
            </div>

            {cacheNotice && (
              <p className="text-xs text-[#9be8c6]">{cacheNotice}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
