import { useMemo, useState } from 'react';
import { BookOpen, Gamepad2, MessageSquare, Send, X } from 'lucide-react';
import { SelectionTarget, WorldState } from '../types/world';
import { biomeLabel, climateLabel } from '../simulation/mapGenerator';
import { getTileAt } from '../simulation/engine';
import { askCitizenDialogue, generateDocumentaryChronicle } from '../services/aiNarrative';

type PanelTab = 'inspect' | 'civs' | 'chronicle' | 'genealogy';

interface InspectorPanelProps {
  world: WorldState;
  selection: SelectionTarget | null;
  tickVersion: number;
  onClose: () => void;
  onFocusTile: (x: number, y: number, zoom?: number) => void;
  onSelect: (target: SelectionTarget) => void;
  onPossessCitizen: (citizenId: string | null) => void;
}

export function InspectorPanel({
  world,
  selection,
  tickVersion,
  onClose,
  onFocusTile,
  onSelect,
  onPossessCitizen,
}: InspectorPanelProps) {
  const [tab, setTab] = useState<PanelTab>('inspect');
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<Record<string, { role: 'player' | 'npc'; text: string }[]>>({});
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [chronicleText, setChronicleText] = useState<string | null>(null);
  const [chronicleLoading, setChronicleLoading] = useState(false);
  const [chronicleError, setChronicleError] = useState<string | null>(null);

  const selectedCitizen = useMemo(() => {
    if (!selection || selection.kind !== 'citizen' || !selection.id) return null;
    return world.citizens.find((c) => c.id === selection.id) ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, selection, tickVersion]);

  const selectedVillage = useMemo(() => {
    if (!selection || selection.kind !== 'village' || !selection.id) return null;
    return world.villages.find((v) => v.id === selection.id) ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, selection, tickVersion]);

  const selectedTile = useMemo(() => {
    if (!selection || selection.kind !== 'tile' || selection.x === undefined || selection.y === undefined) return null;
    return getTileAt(world, selection.x, selection.y);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, selection, tickVersion]);

  const familyGroups = useMemo(() => {
    const groups = new Map<string, typeof world.genealogy>();
    for (const node of world.genealogy) {
      const list = groups.get(node.familyName) ?? [];
      list.push(node);
      groups.set(node.familyName, list);
    }
    return Array.from(groups.entries())
      .map(([family, members]) => ({
        family,
        members: members.sort((a, b) => a.generation - b.generation || a.birthYear - b.birthYear),
      }))
      .sort((a, b) => b.members.length - a.members.length)
      .slice(0, 14);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, tickVersion]);

  const handleSendDialogue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCitizen || !chatInput.trim() || chatLoading) return;
    const msg = chatInput.trim();
    setChatInput('');
    setChatError(null);
    setChatHistory((prev) => ({
      ...prev,
      [selectedCitizen.id]: [...(prev[selectedCitizen.id] ?? []), { role: 'player', text: msg }],
    }));
    setChatLoading(true);
    try {
      const reply = await askCitizenDialogue(world, selectedCitizen, msg);
      setChatHistory((prev) => ({
        ...prev,
        [selectedCitizen.id]: [...(prev[selectedCitizen.id] ?? []), { role: 'npc', text: reply }],
      }));
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Erreur de dialogue.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleGenerateChronicle = async (focusTitle?: string) => {
    if (chronicleLoading) return;
    setChronicleLoading(true);
    setChronicleError(null);
    try {
      const text = await generateDocumentaryChronicle(world, focusTitle);
      setChronicleText(text);
    } catch (err) {
      setChronicleError(err instanceof Error ? err.message : 'Erreur lors de la rédaction.');
    } finally {
      setChronicleLoading(false);
    }
  };

  return (
    <aside className="pointer-events-auto absolute top-14 right-0 bottom-0 z-30 flex w-full max-w-[350px] flex-col border-l border-[#f3ede0]/12 bg-[#0d141d]/94 text-[#f3ede0] backdrop-blur-md">
      {/* Tabs */}
      <div className="flex items-center justify-between border-b border-[#f3ede0]/10 px-2 pt-2">
        <div className="flex flex-1 items-center gap-0.5">
          {(
            [
              ['inspect', 'Inspecter'],
              ['civs', 'Civs'],
              ['chronicle', 'Chronique'],
              ['genealogy', 'Lignées'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`border-b-2 px-2.5 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === id
                  ? 'border-[#d99b38] text-[#f8f3e8]'
                  : 'border-transparent text-[#f3ede0]/55 hover:text-[#f3ede0]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          onClick={onClose}
          aria-label="Fermer le panneau"
          className="mb-1 rounded p-1.5 text-[#f3ede0]/60 hover:bg-[#f3ede0]/10 hover:text-[#f3ede0]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="atlas-scroll flex-1 overflow-y-auto p-4 pb-24">
        {tab === 'inspect' && (
          <>
            {selectedCitizen ? (
              <div className="space-y-4">
                <div className="border-b border-[#f3ede0]/10 pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-semibold text-[#f8f3e8]">
                        {selectedCitizen.name} {selectedCitizen.familyName}
                      </h3>
                      <p className="text-xs text-[#f3ede0]/60 font-mono-tabular">
                        {selectedCitizen.age} ans · {selectedCitizen.profession} · Gén. {selectedCitizen.generation}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      onClick={() => {
                        if (selectedCitizen.controlledByPlayer) {
                          onPossessCitizen(null);
                        } else {
                          onPossessCitizen(selectedCitizen.id);
                        }
                      }}
                      className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                        selectedCitizen.controlledByPlayer
                          ? 'bg-[#57cc99] text-[#0b1118]'
                          : 'bg-[#d99b38] text-[#0b1118] hover:bg-[#e7ad4f]'
                      }`}
                    >
                      <Gamepad2 className="h-3.5 w-3.5" />
                      {selectedCitizen.controlledByPlayer ? 'Arrêter le contrôle' : 'Prendre le contrôle'}
                    </button>
                    <button
                      onClick={() => onFocusTile(selectedCitizen.x, selectedCitizen.y, 2.8)}
                      className="rounded-lg border border-[#f3ede0]/15 px-3 py-2 text-xs text-[#f3ede0]/85 hover:bg-[#f3ede0]/10"
                    >
                      Centrer
                    </button>
                  </div>
                </div>

                {/* Vital stats */}
                <div className="grid grid-cols-3 gap-2 text-center font-mono-tabular">
                  <div className="rounded-lg bg-[#131d29] p-2">
                    <div className="text-sm font-semibold text-[#f8f3e8]">{Math.round(selectedCitizen.health)}</div>
                    <div className="text-[10px] text-[#f3ede0]/55">Santé</div>
                  </div>
                  <div className="rounded-lg bg-[#131d29] p-2">
                    <div className="text-sm font-semibold text-[#f8f3e8]">{Math.round(selectedCitizen.happiness)}</div>
                    <div className="text-[10px] text-[#f3ede0]/55">Moral</div>
                  </div>
                  <div className="rounded-lg bg-[#131d29] p-2">
                    <div className="text-sm font-semibold text-[#f8f3e8]">{Math.round(selectedCitizen.energy)}</div>
                    <div className="text-[10px] text-[#f3ede0]/55">Énergie</div>
                  </div>
                </div>

                {/* Identity details */}
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#f3ede0]/55">Émotion</span>
                    <span className="text-[#f8f3e8]">{selectedCitizen.emotion}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#f3ede0]/55">Caractère</span>
                    <span className="text-right text-[#f8f3e8]">{selectedCitizen.personality.join(' · ')}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#f3ede0]/55">Ambition</span>
                    <span className="text-right text-[#f8f3e8]">{selectedCitizen.ambition}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#f3ede0]/55">Opinion</span>
                    <span className="text-right text-[#f8f3e8]">{selectedCitizen.opinion}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#f3ede0]/55">Famille</span>
                    <span className="text-right text-[#f8f3e8] font-mono-tabular">
                      {selectedCitizen.spouseId ? 'Marié(e)' : 'Célibataire'} · {selectedCitizen.childIds.length} enfant(s)
                    </span>
                  </div>
                </div>

                {/* Skills */}
                <div className="border-t border-[#f3ede0]/10 pt-3">
                  <p className="mb-2 text-xs font-medium text-[#f3ede0]/60">Compétences</p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs font-mono-tabular">
                    <span>Collecte : {selectedCitizen.skills.gathering}</span>
                    <span>Construction : {selectedCitizen.skills.building}</span>
                    <span>Agriculture : {selectedCitizen.skills.farming}</span>
                    <span>Artisanat : {selectedCitizen.skills.craft}</span>
                    <span>Savoir : {selectedCitizen.skills.knowledge}</span>
                    <span>Commandement : {selectedCitizen.skills.leadership}</span>
                  </div>
                </div>

                {/* Memories */}
                <div className="border-t border-[#f3ede0]/10 pt-3">
                  <p className="mb-2 text-xs font-medium text-[#f3ede0]/60">Souvenirs marquants</p>
                  <ul className="space-y-1.5 text-xs text-[#f3ede0]/80">
                    {selectedCitizen.memories.slice(-5).map((m, i) => (
                      <li key={i}>
                        <span className="font-mono-tabular text-[#d99b38]">An {m.year}</span> · {m.text}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Gemini Dialogue */}
                <div className="border-t border-[#f3ede0]/10 pt-3">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#d99b38]">
                    <MessageSquare className="h-3.5 w-3.5" />
                    Parler avec {selectedCitizen.name}
                  </p>
                  <div className="space-y-2 max-h-40 overflow-y-auto atlas-scroll mb-2">
                    {(chatHistory[selectedCitizen.id] ?? []).map((entry, idx) => (
                      <div
                        key={idx}
                        className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
                          entry.role === 'player'
                            ? 'bg-[#1a2838] text-[#f8f3e8] ml-4'
                            : 'bg-[#131d29] text-[#f3ede0]/90 mr-2'
                        }`}
                      >
                        {entry.text}
                      </div>
                    ))}
                  </div>
                  {chatError && <p className="mb-2 text-[11px] text-[#e37d7d]">{chatError}</p>}
                  <form onSubmit={handleSendDialogue} className="flex gap-1.5">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Poser une question..."
                      className="flex-1 rounded-lg border border-[#f3ede0]/15 bg-[#0b1118] px-3 py-2 text-xs text-[#f8f3e8] outline-none focus:border-[#d99b38]"
                    />
                    <button
                      type="submit"
                      disabled={chatLoading || !chatInput.trim()}
                      aria-label="Envoyer"
                      className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#d99b38] text-[#0b1118] transition-colors hover:bg-[#e7ad4f] disabled:opacity-45"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </div>
              </div>
            ) : selectedVillage ? (
              <div className="space-y-4">
                <div className="border-b border-[#f3ede0]/10 pb-3">
                  <p className="text-[11px] text-[#d99b38]">
                    {selectedVillage.isCapital ? 'Capitale' : selectedVillage.tier}
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#f8f3e8]">
                    {selectedVillage.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#f3ede0]/60 font-mono-tabular">
                    Fondée en l’an {selectedVillage.foundedYear} · {selectedVillage.populationIds.length} habitants
                  </p>
                  <button
                    onClick={() => onFocusTile(selectedVillage.x, selectedVillage.y, 2.2)}
                    className="mt-2.5 rounded-lg border border-[#f3ede0]/15 px-3 py-1.5 text-xs text-[#f3ede0]/85 hover:bg-[#f3ede0]/10"
                  >
                    Centrer la caméra
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-mono-tabular">
                  <div className="rounded-lg bg-[#131d29] p-2.5">
                    <span className="text-[#f3ede0]/55 block text-[10px]">Nourriture</span>
                    <span className="text-sm font-semibold">{selectedVillage.resources.food}</span>
                  </div>
                  <div className="rounded-lg bg-[#131d29] p-2.5">
                    <span className="text-[#f3ede0]/55 block text-[10px]">Bois</span>
                    <span className="text-sm font-semibold">{selectedVillage.resources.wood}</span>
                  </div>
                  <div className="rounded-lg bg-[#131d29] p-2.5">
                    <span className="text-[#f3ede0]/55 block text-[10px]">Pierre</span>
                    <span className="text-sm font-semibold">{selectedVillage.resources.stone}</span>
                  </div>
                  <div className="rounded-lg bg-[#131d29] p-2.5">
                    <span className="text-[#f3ede0]/55 block text-[10px]">Or</span>
                    <span className="text-sm font-semibold">{selectedVillage.resources.gold}</span>
                  </div>
                </div>

                <div className="border-t border-[#f3ede0]/10 pt-3 text-xs space-y-1.5">
                  <p className="font-medium text-[#f3ede0]/60 mb-2">Infrastructures</p>
                  <div className="flex justify-between"><span>Habitations</span><span className="font-mono-tabular">{selectedVillage.buildings.huts}</span></div>
                  <div className="flex justify-between"><span>Fermes</span><span className="font-mono-tabular">{selectedVillage.buildings.farms}</span></div>
                  <div className="flex justify-between"><span>Ateliers</span><span className="font-mono-tabular">{selectedVillage.buildings.workshops}</span></div>
                  <div className="flex justify-between"><span>Académies</span><span className="font-mono-tabular">{selectedVillage.buildings.academy}</span></div>
                  <div className="flex justify-between"><span>Monuments</span><span className="font-mono-tabular">{selectedVillage.buildings.monument}</span></div>
                </div>
              </div>
            ) : selectedTile ? (
              <div className="space-y-3 text-xs">
                <h3 className="font-display text-base font-semibold text-[#f8f3e8]">
                  {biomeLabel(selectedTile.biome)}
                </h3>
                <p className="font-mono-tabular text-[#f3ede0]/60">
                  Coordonnées ({selectedTile.x}, {selectedTile.y}) · Climat {climateLabel(selectedTile.climate).toLowerCase()}
                </p>
                <div className="space-y-1.5 border-t border-[#f3ede0]/10 pt-3 font-mono-tabular">
                  <div className="flex justify-between"><span>Altitude</span><span>{Math.round(selectedTile.elevation * 100)}%</span></div>
                  <div className="flex justify-between"><span>Fertilité</span><span>{Math.round(selectedTile.fertility * 100)}%</span></div>
                  <div className="flex justify-between"><span>Bois disponible</span><span>{selectedTile.resourceWood}</span></div>
                  <div className="flex justify-between"><span>Ressources vivrières</span><span>{selectedTile.resourceFood}</span></div>
                  <div className="flex justify-between"><span>Pierre / minerai</span><span>{selectedTile.resourceStone}</span></div>
                </div>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-[#f3ede0]/60">
                Cliquez sur un habitant, un village ou une parcelle de la carte pour consulter ses détails.
              </div>
            )}
          </>
        )}

        {tab === 'civs' && (
          <div className="space-y-4">
            {world.civilizations.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#f3ede0]/60">
                Aucune civilisation établie pour le moment. Placez un village pour en fonder une.
              </p>
            ) : (
              world.civilizations.map((civ) => {
                const civVillages = world.villages.filter((v) => v.civId === civ.id);
                const pop = world.citizens.filter((c) => c.alive && c.civId === civ.id).length;
                return (
                  <div key={civ.id} className="border-b border-[#f3ede0]/10 pb-4 last:border-b-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-3 w-3 rounded-sm shrink-0"
                        style={{ backgroundColor: civ.color }}
                      />
                      <h3 className="font-display text-sm font-semibold text-[#f8f3e8] truncate">
                        {civ.bannerSymbol} {civ.name}
                      </h3>
                    </div>
                    <p className="mt-1 text-[11px] italic text-[#f3ede0]/55">« {civ.motto} »</p>
                    <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs font-mono-tabular text-[#f3ede0]/80">
                      <span>Régime : {civ.government}</span>
                      <span>Pop. : {pop}</span>
                      <span>Ère : {civ.era}</span>
                      <span>Or : {civ.economyGold}</span>
                      <span>Inflation : {civ.inflationRate}%</span>
                      <span>Armée : {civ.militaryPower}</span>
                    </div>
                    <p className="mt-2 text-[11px] text-[#f3ede0]/55">
                      Langue {civ.languageName} · {civ.religionName} · {civ.cultureTrait}
                    </p>
                    {civ.unlockedTechs.length > 0 && (
                      <p className="mt-1 text-[11px] text-[#d99b38]">
                        {civ.unlockedTechs.length} technologie(s) maîtrisée(s)
                      </p>
                    )}
                    {civVillages.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {civVillages.map((v) => (
                          <button
                            key={v.id}
                            onClick={() => {
                              onSelect({ kind: 'village', id: v.id });
                              onFocusTile(v.x, v.y, 2.2);
                              setTab('inspect');
                            }}
                            className="rounded border border-[#f3ede0]/15 bg-[#131d29] px-2 py-1 text-[11px] text-[#f3ede0]/85 hover:border-[#d99b38]/60"
                          >
                            {v.name} ({v.populationIds.length})
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'chronicle' && (
          <div className="space-y-4">
            <div className="rounded-lg border border-[#f3ede0]/12 bg-[#121c27] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-medium text-[#d99b38]">
                  <BookOpen className="h-3.5 w-3.5" />
                  Récit documentaire
                </span>
                <button
                  onClick={() => void handleGenerateChronicle()}
                  disabled={chronicleLoading}
                  className="rounded-md bg-[#d99b38] px-3 py-1.5 text-[11px] font-semibold text-[#0b1118] transition-colors hover:bg-[#e7ad4f] disabled:opacity-50"
                >
                  {chronicleLoading ? 'Rédaction...' : 'Générer'}
                </button>
              </div>
              {chronicleError && <p className="mt-2 text-xs text-[#e37d7d]">{chronicleError}</p>}
              {chronicleText ? (
                <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-[#f3ede0]/88">
                  {chronicleText}
                </p>
              ) : (
                <p className="mt-2 text-[11px] text-[#f3ede0]/55">
                  Rédige un résumé historique narratif fondé sur les événements réels enregistrés par le moteur.
                </p>
              )}
            </div>

            {world.milestones.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-[#d99b38]">Bilans de cycles</p>
                <div className="space-y-2.5">
                  {[...world.milestones].reverse().map((m) => (
                    <div key={m.id} className="border-b border-[#f3ede0]/10 pb-2 text-xs">
                      <div className="font-semibold text-[#f8f3e8]">
                        An {m.year} · Cycle de {m.interval} ans
                      </div>
                      <p className="mt-0.5 text-[#f3ede0]/70">{m.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="mb-2 text-xs font-medium text-[#f3ede0]/60">Chronologie des événements</p>
              <div className="space-y-2.5">
                {[...world.events].reverse().slice(0, 35).map((e) => (
                  <div key={e.id} className="text-xs">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#f3ede0]/50 font-mono-tabular">
                      <span>An {e.year}</span>
                      <span>·</span>
                      <span>{e.season}</span>
                    </div>
                    <div className="font-medium text-[#f8f3e8]">{e.title}</div>
                    <div className="text-[#f3ede0]/70">{e.description}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'genealogy' && (
          <div className="space-y-4">
            {familyGroups.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#f3ede0]/60">
                Aucune lignée enregistrée pour le moment.
              </p>
            ) : (
              familyGroups.map((group) => (
                <div key={group.family} className="border-b border-[#f3ede0]/10 pb-3 last:border-b-0">
                  <div className="flex items-baseline justify-between">
                    <h3 className="font-display text-sm font-semibold text-[#f8f3e8]">
                      Maison {group.family}
                    </h3>
                    <span className="font-mono-tabular text-[11px] text-[#f3ede0]/50">
                      {group.members.length} membre(s)
                    </span>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {group.members.slice(0, 8).map((m) => (
                      <button
                        key={m.id}
                        disabled={!m.alive}
                        onClick={() => {
                          if (!m.alive) return;
                          onSelect({ kind: 'citizen', id: m.id });
                          const cit = world.citizens.find((c) => c.id === m.id);
                          if (cit) onFocusTile(cit.x, cit.y, 2.8);
                          setTab('inspect');
                        }}
                        className={`flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs transition-colors ${
                          m.alive ? 'hover:bg-[#f3ede0]/10 text-[#f3ede0]/90' : 'text-[#f3ede0]/45'
                        }`}
                      >
                        <span className="truncate">
                          G{m.generation} · {m.name} ({m.profession})
                        </span>
                        <span className="font-mono-tabular text-[10px] shrink-0 ml-2">
                          {m.birthYear}–{m.deathYear ?? '…'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
