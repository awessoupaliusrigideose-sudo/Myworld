import { useRef, useState } from 'react';
import { Download, Trash2, Upload, X } from 'lucide-react';
import { WorldSummary } from '../types/world';
import { downloadAllLocalBackupsJson, importWorldBackupFile } from '../services/worldStorage';

interface WorldListModalProps {
  worlds: WorldSummary[];
  loading: boolean;
  onClose: () => void;
  onLoad: (world: WorldSummary) => void;
  onDelete: (world: WorldSummary) => void;
  onRefresh: () => void;
}

function formatRelative(iso: string): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  if (diffMin < 1) return 'À l’instant';
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const hours = Math.floor(diffMin / 60);
  if (hours < 24) return `Il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  return `Il y a ${days} j`;
}

export function WorldListModal({ worlds, loading, onClose, onLoad, onDelete, onRefresh }: WorldListModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleExportAll = () => {
    setError(null);
    const count = downloadAllLocalBackupsJson();
    if (count === 0) {
      setNotice('Aucune sauvegarde locale à exporter pour le moment.');
    } else {
      setNotice(`${count} sauvegarde(s) exportée(s) en fichier JSON.`);
    }
  };

  const handleImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setNotice(null);
    try {
      const res = await importWorldBackupFile(file);
      setNotice(`${res.imported} monde(s) importé(s) avec succès en local.`);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de l’importation.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060a0f]/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[84vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#f3ede0]/15 bg-[#101822] text-[#f3ede0]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f3ede0]/10 px-6 py-4">
          <h2 className="font-display text-lg font-semibold text-[#f8f3e8]">
            Mondes et sauvegardes
          </h2>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportAll}
              className="flex items-center gap-1.5 rounded-lg border border-[#f3ede0]/15 px-3 py-1.5 text-xs text-[#f3ede0]/85 hover:bg-[#f3ede0]/10 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#d99b38]" />
              Exporter (.json)
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-lg border border-[#f3ede0]/15 px-3 py-1.5 text-xs text-[#f3ede0]/85 hover:bg-[#f3ede0]/10 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 text-[#d99b38]" />
              Importer (.json)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportChange(e)}
              className="hidden"
            />
            <button
              onClick={onClose}
              aria-label="Fermer"
              className="rounded-lg p-2 text-[#f3ede0]/60 transition-colors hover:bg-[#f3ede0]/10 hover:text-[#f3ede0]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="atlas-scroll flex-1 overflow-y-auto p-6">
          {notice && (
            <p className="mb-4 rounded-lg border border-[#57cc99]/35 bg-[#57cc99]/10 px-4 py-2 text-xs text-[#9be8c6]">
              {notice}
            </p>
          )}
          {error && (
            <p className="mb-4 rounded-lg border border-[#c44b4b]/40 bg-[#c44b4b]/10 px-4 py-2 text-xs text-[#f0a3a3]">
              {error}
            </p>
          )}

          {loading ? (
            <p className="py-12 text-center text-sm text-[#f3ede0]/60">Chargement des mondes...</p>
          ) : worlds.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-[#f3ede0]/75">Aucun monde sauvegardé pour le moment.</p>
              <p className="mt-1 text-xs text-[#f3ede0]/50">
                Créez un monde ou importez un fichier de sauvegarde JSON pour jouer hors ligne.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#f3ede0]/10">
              {worlds.map((w) => (
                <div
                  key={`${w.source}_${w.id}`}
                  className="flex flex-col justify-between gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-display text-base font-semibold text-[#f8f3e8]">
                        {w.name}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#f3ede0]/60 font-mono-tabular">
                      <span>An {Math.floor(w.year)}</span>
                      <span>·</span>
                      <span>{w.population} hab.</span>
                      <span>·</span>
                      <span>{w.villageCount} villages</span>
                      <span>·</span>
                      <span>{w.source === 'cloud' ? 'Cloud + Local' : 'Local (Hors ligne)'}</span>
                      <span>·</span>
                      <span>{formatRelative(w.updatedAtIso)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => onLoad(w)}
                      className="rounded-lg bg-[#d99b38] px-4 py-2 text-xs font-semibold text-[#0b1118] transition-colors hover:bg-[#e7ad4f] whitespace-nowrap"
                    >
                      Ouvrir
                    </button>
                    <button
                      onClick={() => onDelete(w)}
                      aria-label={`Supprimer ${w.name}`}
                      className="rounded-lg border border-[#f3ede0]/15 p-2 text-[#f3ede0]/65 transition-colors hover:border-[#c44b4b]/60 hover:text-[#e58585]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
