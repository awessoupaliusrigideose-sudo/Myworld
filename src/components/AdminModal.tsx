import { useEffect, useState } from 'react';
import { Download, History, Shield, Trash2, Users, X } from 'lucide-react';
import { WorldState } from '../types/world';
import {
  AdminWorldSummary,
  deleteSavedWorld,
  downloadWorldBackupJson,
  listAllMembersAdmin,
  listAllWorldsAdmin,
  loadWorldById,
  MemberProfileSummary,
} from '../services/worldStorage';

interface AdminModalProps {
  onClose: () => void;
  onOpenWorld: (world: WorldState) => void;
}

export function AdminModal({ onClose, onOpenWorld }: AdminModalProps) {
  const [tab, setTab] = useState<'worlds' | 'members'>('worlds');
  const [worlds, setWorlds] = useState<AdminWorldSummary[]>([]);
  const [members, setMembers] = useState<MemberProfileSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedHistoryWorld, setSelectedHistoryWorld] = useState<WorldState | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const [mList, wList] = await Promise.all([listAllMembersAdmin(), listAllWorldsAdmin()]);
      setMembers(mList);
      setWorlds(wList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger les données administrateur.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const handleInspectHistory = async (w: AdminWorldSummary) => {
    setBusyId(w.id);
    setError(null);
    try {
      const full = await loadWorldById(w.id, 'cloud', w.ownerId);
      if (full) {
        setSelectedHistoryWorld(full);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec du chargement de l’historique.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTakeControl = async (w: AdminWorldSummary) => {
    setBusyId(w.id);
    setError(null);
    try {
      const full = await loadWorldById(w.id, 'cloud', w.ownerId);
      if (full) {
        onOpenWorld(full);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’ouvrir ce monde.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = async (w: AdminWorldSummary) => {
    setBusyId(w.id);
    try {
      const full = await loadWorldById(w.id, 'cloud', w.ownerId);
      if (full) downloadWorldBackupJson(full);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export impossible.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (w: AdminWorldSummary) => {
    setBusyId(w.id);
    try {
      await deleteSavedWorld(w.id, 'cloud', w.ownerId);
      setWorlds((prev) => prev.filter((item) => !(item.id === w.id && item.ownerId === w.ownerId)));
      setConfirmDeleteKey(null);
      if (selectedHistoryWorld?.id === w.id) setSelectedHistoryWorld(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060a0f]/82 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#d99b38]/35 bg-[#101822] text-[#f3ede0]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#f3ede0]/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-[#d99b38]" />
            <div>
              <h2 className="font-display text-lg font-semibold text-[#f8f3e8]">
                Administration des membres et des mondes
              </h2>
              <p className="text-xs text-[#f3ede0]/55">
                {members.length} membre(s) · {worlds.length} monde(s) cloud
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void refresh()}
              className="rounded-lg border border-[#f3ede0]/15 px-3 py-1.5 text-xs text-[#f3ede0]/80 hover:bg-[#f3ede0]/10"
            >
              Actualiser
            </button>
            <button
              onClick={onClose}
              aria-label="Fermer"
              className="rounded-lg p-2 text-[#f3ede0]/60 hover:bg-[#f3ede0]/10 hover:text-[#f3ede0]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[#f3ede0]/10 px-6">
          <button
            onClick={() => {
              setTab('worlds');
              setSelectedHistoryWorld(null);
            }}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-3 text-xs font-medium transition-colors ${
              tab === 'worlds'
                ? 'border-[#d99b38] text-[#f8f3e8]'
                : 'border-transparent text-[#f3ede0]/55 hover:text-[#f3ede0]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Mondes et historiques ({worlds.length})
          </button>
          <button
            onClick={() => {
              setTab('members');
              setSelectedHistoryWorld(null);
            }}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-3 text-xs font-medium transition-colors ${
              tab === 'members'
                ? 'border-[#d99b38] text-[#f8f3e8]'
                : 'border-transparent text-[#f3ede0]/55 hover:text-[#f3ede0]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Membres ({members.length})
          </button>
        </div>

        {/* Body */}
        <div className="atlas-scroll flex-1 overflow-y-auto p-6">
          {error && (
            <p className="mb-4 rounded-lg border border-[#c44b4b]/40 bg-[#c44b4b]/10 px-4 py-2.5 text-xs text-[#f0a3a3]">
              {error}
            </p>
          )}

          {loading ? (
            <p className="py-12 text-center text-sm text-[#f3ede0]/60">Chargement...</p>
          ) : selectedHistoryWorld ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f3ede0]/10 pb-3">
                <div>
                  <button
                    onClick={() => setSelectedHistoryWorld(null)}
                    className="text-xs text-[#d99b38] hover:underline"
                  >
                    ← Retour à la liste
                  </button>
                  <h3 className="mt-1 font-display text-lg font-semibold text-[#f8f3e8]">
                    {selectedHistoryWorld.name}
                  </h3>
                  <p className="font-mono-tabular text-xs text-[#f3ede0]/60">
                    An {Math.floor(selectedHistoryWorld.year)} · {selectedHistoryWorld.citizens.filter((c) => c.alive).length} hab. · {selectedHistoryWorld.villages.length} villages · {selectedHistoryWorld.civilizations.length} civ.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => downloadWorldBackupJson(selectedHistoryWorld)}
                    className="flex items-center gap-1.5 rounded-lg border border-[#f3ede0]/15 px-3 py-2 text-xs text-[#f3ede0]/90 hover:bg-[#f3ede0]/10"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Exporter JSON
                  </button>
                  <button
                    onClick={() => {
                      onOpenWorld(selectedHistoryWorld);
                      onClose();
                    }}
                    className="rounded-lg bg-[#d99b38] px-4 py-2 text-xs font-semibold text-[#0b1118] hover:bg-[#e7ad4f]"
                  >
                    Prendre le contrôle
                  </button>
                </div>
              </div>

              {selectedHistoryWorld.milestones.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-medium text-[#d99b38]">Bilans de cycles</p>
                  <div className="space-y-2">
                    {[...selectedHistoryWorld.milestones].reverse().map((m) => (
                      <div key={m.id} className="rounded-lg bg-[#131d29] p-3 text-xs">
                        <div className="font-semibold text-[#f8f3e8]">
                          An {m.year} · Cycle de {m.interval} ans
                        </div>
                        <p className="mt-0.5 text-[#f3ede0]/75">{m.summary}</p>
                        <p className="mt-0.5 text-[#d99b38]">{m.majorShift}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="mb-2 text-xs font-medium text-[#f3ede0]/65">
                  Chronologie complète ({selectedHistoryWorld.events.length} événements)
                </p>
                <div className="space-y-2 text-xs">
                  {[...selectedHistoryWorld.events].reverse().map((e) => (
                    <div key={e.id} className="border-b border-[#f3ede0]/8 pb-2">
                      <span className="font-mono-tabular text-[#d99b38]">An {e.year} · {e.season}</span>
                      <span className="mx-1.5 text-[#f3ede0]/40">—</span>
                      <span className="font-medium text-[#f8f3e8]">{e.title}</span>
                      <p className="mt-0.5 text-[#f3ede0]/70">{e.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : tab === 'worlds' ? (
            worlds.length === 0 ? (
              <p className="py-12 text-center text-sm text-[#f3ede0]/60">
                Aucun monde cloud enregistré pour l’instant.
              </p>
            ) : (
              <div className="divide-y divide-[#f3ede0]/10">
                {worlds.map((w) => {
                  const rowKey = `${w.ownerId}_${w.id}`;
                  const confirming = confirmDeleteKey === rowKey;
                  return (
                    <div
                      key={rowKey}
                      className="flex flex-col justify-between gap-3 py-4 first:pt-0 last:pb-0 md:flex-row md:items-center"
                    >
                      <div className="min-w-0">
                        <div className="font-display text-base font-semibold text-[#f8f3e8] truncate">
                          {w.name}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#f3ede0]/60 font-mono-tabular">
                          <span className="text-[#d99b38]">{w.ownerName}</span>
                          <span>·</span>
                          <span>An {Math.floor(w.year)}</span>
                          <span>·</span>
                          <span>{w.population} hab.</span>
                          <span>·</span>
                          <span>{w.villageCount} villages</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          disabled={busyId === w.id}
                          onClick={() => void handleInspectHistory(w)}
                          className="rounded-lg border border-[#f3ede0]/15 px-3 py-2 text-xs text-[#f3ede0]/85 hover:bg-[#f3ede0]/10"
                        >
                          Historique
                        </button>
                        <button
                          disabled={busyId === w.id}
                          onClick={() => void handleExport(w)}
                          aria-label="Exporter JSON"
                          className="rounded-lg border border-[#f3ede0]/15 p-2 text-[#f3ede0]/75 hover:bg-[#f3ede0]/10"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          disabled={busyId === w.id}
                          onClick={() => void handleTakeControl(w)}
                          className="rounded-lg bg-[#d99b38] px-3.5 py-2 text-xs font-semibold text-[#0b1118] hover:bg-[#e7ad4f]"
                        >
                          Ouvrir
                        </button>
                        {confirming ? (
                          <button
                            disabled={busyId === w.id}
                            onClick={() => void handleDelete(w)}
                            className="rounded-lg bg-[#c44b4b] px-3 py-2 text-xs font-semibold text-white hover:bg-[#d65c5c]"
                          >
                            Confirmer
                          </button>
                        ) : (
                          <button
                            onClick={() => setConfirmDeleteKey(rowKey)}
                            aria-label="Supprimer"
                            className="rounded-lg border border-[#f3ede0]/15 p-2 text-[#f3ede0]/65 hover:border-[#c44b4b]/60 hover:text-[#e58585]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : members.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#f3ede0]/60">Aucun membre enregistré.</p>
          ) : (
            <div className="divide-y divide-[#f3ede0]/10">
              {members.map((m) => {
                const count = worlds.filter((w) => w.ownerId === m.uid).length;
                return (
                  <div key={m.uid} className="flex items-center justify-between py-3.5 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium text-[#f8f3e8] truncate">{m.displayName}</div>
                      <div className="font-mono-tabular text-[11px] text-[#f3ede0]/45 truncate">
                        {m.uid}
                      </div>
                    </div>
                    <span className="font-mono-tabular text-xs text-[#d99b38] shrink-0">
                      {count} monde(s)
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
