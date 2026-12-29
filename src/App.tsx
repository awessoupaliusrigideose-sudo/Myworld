import { useCallback, useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  CreatorTool,
  GameSettings,
  ReconnectionReport,
  SelectionTarget,
  WorldConfig,
  WorldState,
  WorldSummary,
} from './types/world';
import { createInitialWorld } from './simulation/engine';
import { WorldScene } from './engine/WorldScene';
import { auth, isAdminUser, signInWithGoogle, signOutUser } from './services/firebase';
import {
  deleteSavedWorld,
  downloadWorldBackupJson,
  listSavedWorlds,
  loadSettings,
  loadWorldById,
  saveSettings,
  saveWorld,
} from './services/worldStorage';
import { runOfflineSimulation } from './services/aiNarrative';
import { soundFx } from './engine/audio';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MainMenu } from './components/MainMenu';
import { NewWorldModal } from './components/NewWorldModal';
import { WorldListModal } from './components/WorldListModal';
import { SettingsModal } from './components/SettingsModal';
import { ReconnectionModal } from './components/ReconnectionModal';
import { AdminModal } from './components/AdminModal';
import { OfflineBanner } from './components/OfflineBanner';
import { WorldHUD } from './components/WorldHUD';
import { InspectorPanel } from './components/InspectorPanel';

type AppView = 'TITLE_MENU' | 'PLAYING';

const PREVIEW_CONFIG: WorldConfig = {
  name: 'Aurelia',
  seed: 424242,
  archetype: 'continents',
  width: 58,
  height: 38,
  initialPopulation: 24,
  climateBalance: 'balanced',
  volcanoCount: 2,
};

export default function App() {
  const [view, setView] = useState<AppView>('TITLE_MENU');
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [showNewModal, setShowNewModal] = useState(false);
  const [showLoadModal, setShowLoadModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);

  const [savedWorlds, setSavedWorlds] = useState<WorldSummary[]>([]);
  const [loadingWorlds, setLoadingWorlds] = useState(false);
  const [reconnectionReport, setReconnectionReport] = useState<ReconnectionReport | null>(null);

  const [speed, setSpeed] = useState(1);
  const [tool, setTool] = useState<CreatorTool>('inspect');
  const [brushSize, setBrushSize] = useState(2);
  const [panelOpen, setPanelOpen] = useState(true);
  const [selection, setSelection] = useState<SelectionTarget | null>(null);
  const [saving, setSaving] = useState(false);
  const [lastSavedText, setLastSavedText] = useState<string | null>(null);
  const [milestoneToast, setMilestoneToast] = useState<{ title: string; summary: string } | null>(null);

  const [hudSnap, setHudSnap] = useState({
    year: 1,
    season: 'Printemps',
    population: 0,
    villageCount: 0,
    civCount: 0,
    hasMilestones: 0,
  });
  const [tickVersion, setTickVersion] = useState(0);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const sceneRef = useRef<WorldScene | null>(null);
  const activeWorldRef = useRef<WorldState | null>(null);
  const dirtyRef = useRef(false);

  const isAdmin = isAdminUser(user);

  // Sync Firebase auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
    });
    return unsub;
  }, []);

  // Offline cache ready notification
  useEffect(() => {
    const onOfflineReady = () => {
      setMilestoneToast({
        title: 'Jeu prêt hors ligne',
        summary: 'Les fichiers sont en cache. Vous pouvez jouer et sauvegarder sans connexion internet.',
      });
      setTimeout(() => setMilestoneToast((c) => (c?.title === 'Jeu prêt hors ligne' ? null : c)), 5000);
    };
    window.addEventListener('genesis-offline-ready', onOfflineReady);
    return () => window.removeEventListener('genesis-offline-ready', onOfflineReady);
  }, []);

  // Boot Phaser 3/4 canvas once with a live ambient world behind the main menu
  useEffect(() => {
    if (!mountRef.current || gameRef.current) return;

    const previewWorld = createInitialWorld(PREVIEW_CONFIG, 'preview_ambient');
    activeWorldRef.current = previewWorld;

    const scene = new WorldScene({
      onSelect: (target) => {
        setSelection(target);
        if (target) setPanelOpen(true);
      },
      onWorldTickUi: (snap) => {
        setHudSnap(snap);
        setTickVersion((v) => v + 1);
      },
      onMilestone: (title, summary) => {
        setMilestoneToast({ title, summary });
        setTimeout(() => {
          setMilestoneToast((curr) => (curr?.title === title ? null : curr));
        }, 6500);
      },
      onWorldModified: () => {
        dirtyRef.current = true;
      },
    });
    scene.loadWorld(previewWorld, true);
    scene.setSettings(settings);
    sceneRef.current = scene;

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: mountRef.current,
      width: window.innerWidth,
      height: window.innerHeight,
      backgroundColor: '#0b1118',
      pixelArt: true,
      antialias: false,
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [scene],
    });
    gameRef.current = game;

    return () => {
      game.destroy(true);
      gameRef.current = null;
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Apply setting updates
  useEffect(() => {
    saveSettings(settings);
    sceneRef.current?.setSettings(settings);
  }, [settings]);

  // Sync tool/speed/brush to Phaser scene
  useEffect(() => {
    sceneRef.current?.setTool(tool);
  }, [tool]);

  useEffect(() => {
    sceneRef.current?.setBrushSize(brushSize);
  }, [brushSize]);

  useEffect(() => {
    sceneRef.current?.setSpeed(speed);
  }, [speed]);

  const handleSave = useCallback(async () => {
    const world = activeWorldRef.current;
    if (!world || view !== 'PLAYING' || saving) return;
    setSaving(true);
    try {
      const res = await saveWorld(world);
      dirtyRef.current = false;
      soundFx.save();
      setLastSavedText(res.source === 'cloud' ? 'Cloud ✓' : 'Local ✓');
      setTimeout(() => setLastSavedText(null), 2600);
    } catch (err) {
      console.error('Save error:', err);
      setLastSavedText('Local ✓');
      setTimeout(() => setLastSavedText(null), 2600);
    } finally {
      setSaving(false);
    }
  }, [saving, view]);

  // Periodic auto-save (every 45 seconds only when playing and enabled)
  useEffect(() => {
    if (view !== 'PLAYING' || !settings.autoSave) return;
    const id = window.setInterval(() => {
      if (dirtyRef.current || speed > 0) {
        void handleSave();
      }
    }, 45000);
    return () => window.clearInterval(id);
  }, [view, settings.autoSave, speed, handleSave]);

  // Keyboard shortcuts
  useEffect(() => {
    if (view !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setSpeed((s) => (s === 0 ? 1 : 0));
      } else if (e.code === 'Escape') {
        sceneRef.current?.possessCitizen(null);
        setSelection(null);
        setTool('inspect');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view]);

  const enterWorld = (world: WorldState) => {
    activeWorldRef.current = world;
    dirtyRef.current = false;
    setSelection(null);
    setTool('inspect');
    setSpeed(1);
    setHudSnap({
      year: Math.floor(world.year),
      season: world.season,
      population: world.citizens.filter((c) => c.alive).length,
      villageCount: world.villages.length,
      civCount: world.civilizations.length,
      hasMilestones: world.milestones.length,
    });
    setPanelOpen(window.innerWidth >= 900);
    setView('PLAYING');
    sceneRef.current?.loadWorld(world, false);
    sceneRef.current?.setSpeed(1);
    sceneRef.current?.setTool('inspect');
  };

  const handleCreateWorld = async (config: WorldConfig) => {
    const world = createInitialWorld(config);
    setShowNewModal(false);
    enterWorld(world);
    try {
      const res = await saveWorld(world);
      setLastSavedText(res.source === 'cloud' ? 'Cloud ✓' : 'Local ✓');
      setTimeout(() => setLastSavedText(null), 2600);
    } catch {
      setLastSavedText('Local ✓');
      setTimeout(() => setLastSavedText(null), 2600);
    }
  };

  const refreshWorldsList = async () => {
    setLoadingWorlds(true);
    try {
      const list = await listSavedWorlds();
      setSavedWorlds(list);
    } catch (err) {
      console.error('List worlds failed:', err);
    } finally {
      setLoadingWorlds(false);
    }
  };

  const openWorldsModal = async () => {
    setShowLoadModal(true);
    await refreshWorldsList();
  };

  const handleLoadWorld = async (summary: WorldSummary) => {
    setShowLoadModal(false);
    const loaded = await loadWorldById(summary.id, summary.source);
    if (!loaded) return;

    const elapsedMin = Math.max(0, (Date.now() - Date.parse(loaded.updatedAtIso)) / 60000);
    if (elapsedMin >= 2) {
      const { world: evolved, report } = await runOfflineSimulation(loaded, elapsedMin);
      enterWorld(evolved);
      if (report.yearsSimulated > 0) {
        setReconnectionReport(report);
        dirtyRef.current = true;
      }
      return;
    }

    enterWorld(loaded);
  };

  const handleDeleteWorld = async (summary: WorldSummary) => {
    await deleteSavedWorld(summary.id, summary.source);
    setSavedWorlds((prev) => prev.filter((w) => !(w.id === summary.id && w.source === summary.source)));
  };

  const handleSignIn = async () => {
    setAuthError(null);
    if (!navigator.onLine) {
      setAuthError('Vous êtes hors ligne. Vous pouvez jouer et sauvegarder en local sans connexion Google.');
      return;
    }
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Connexion Google impossible.');
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
  };

  const controlledCitizen =
    view === 'PLAYING'
      ? activeWorldRef.current?.citizens.find((c) => c.alive && c.controlledByPlayer) ?? null
      : null;

  return (
    <ErrorBoundary>
      <div className="relative h-full w-full overflow-hidden bg-[#0b1118]">
        {/* Full-viewport Phaser 3/4 Canvas */}
        <div ref={mountRef} className="absolute inset-0 z-0 h-full w-full" />

        {view === 'TITLE_MENU' && (
          <MainMenu
            user={user}
            isAdmin={isAdmin}
            authLoading={authLoading}
            authError={authError}
            onNewWorld={() => setShowNewModal(true)}
            onOpenWorlds={() => void openWorldsModal()}
            onOpenSettings={() => setShowSettings(true)}
            onOpenAdmin={() => setShowAdminModal(true)}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => void handleSignOut()}
          />
        )}

        {view === 'PLAYING' && activeWorldRef.current && (
          <>
            <WorldHUD
              worldName={activeWorldRef.current.name}
              year={hudSnap.year}
              season={hudSnap.season}
              population={hudSnap.population}
              villageCount={hudSnap.villageCount}
              civCount={hudSnap.civCount}
              speed={speed}
              tool={tool}
              brushSize={brushSize}
              panelOpen={panelOpen}
              saving={saving}
              lastSavedText={lastSavedText}
              controlledCitizenName={
                controlledCitizen ? `${controlledCitizen.name} ${controlledCitizen.familyName}` : null
              }
              onSetSpeed={setSpeed}
              onSetTool={setTool}
              onSetBrushSize={setBrushSize}
              onSave={() => void handleSave()}
              onExport={() => {
                if (activeWorldRef.current) downloadWorldBackupJson(activeWorldRef.current);
              }}
              onTogglePanel={() => setPanelOpen((o) => !o)}
              onOpenSettings={() => setShowSettings(true)}
              onReturnMenu={() => {
                sceneRef.current?.setAmbientMode(true);
                setView('TITLE_MENU');
              }}
              onZoomIn={() => sceneRef.current?.zoomBy(1.25)}
              onZoomOut={() => sceneRef.current?.zoomBy(0.8)}
              onResetCam={() => sceneRef.current?.resetCamera()}
              onReleaseControl={() => {
                sceneRef.current?.possessCitizen(null);
                setTool('inspect');
              }}
            />

            {panelOpen && (
              <InspectorPanel
                world={activeWorldRef.current}
                selection={selection}
                tickVersion={tickVersion}
                onClose={() => setPanelOpen(false)}
                onFocusTile={(x, y, z) => sceneRef.current?.focusOnTile(x, y, z)}
                onSelect={(t) => {
                  setSelection(t);
                  sceneRef.current?.setSelection(t);
                }}
                onPossessCitizen={(id) => {
                  sceneRef.current?.possessCitizen(id);
                  if (id) setTool('control');
                }}
              />
            )}

            {milestoneToast && (
              <div className="pointer-events-none absolute top-16 left-4 z-40 max-w-sm rounded-xl border border-[#d99b38]/40 bg-[#0d141d]/94 p-4 text-[#f3ede0] backdrop-blur-md">
                <div className="font-display text-xs font-semibold text-[#d99b38]">
                  {milestoneToast.title}
                </div>
                <p className="mt-1 text-xs text-[#f3ede0]/85">{milestoneToast.summary}</p>
              </div>
            )}
          </>
        )}

        <OfflineBanner />

        {showNewModal && (
          <NewWorldModal
            onClose={() => setShowNewModal(false)}
            onCreate={(cfg) => void handleCreateWorld(cfg)}
          />
        )}

        {showLoadModal && (
          <WorldListModal
            worlds={savedWorlds}
            loading={loadingWorlds}
            onClose={() => setShowLoadModal(false)}
            onLoad={(w) => void handleLoadWorld(w)}
            onDelete={(w) => void handleDeleteWorld(w)}
            onRefresh={() => void refreshWorldsList()}
          />
        )}

        {showSettings && (
          <SettingsModal
            settings={settings}
            onChange={setSettings}
            onClose={() => setShowSettings(false)}
          />
        )}

        {showAdminModal && isAdmin && (
          <AdminModal
            onClose={() => setShowAdminModal(false)}
            onOpenWorld={(world) => enterWorld(world)}
          />
        )}

        {reconnectionReport && (
          <ReconnectionModal
            report={reconnectionReport}
            onClose={() => setReconnectionReport(null)}
          />
        )}
      </div>
    </ErrorBoundary>
  );
}
