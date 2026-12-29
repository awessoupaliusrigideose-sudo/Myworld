import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { GameSettings, WorldState, WorldSummary } from '../types/world';
import {
  decodeTilesRle,
  encodeTilesRle,
  rebuildTileOwnership,
  serializeWorldForFirestore,
} from '../simulation/serialization';
import {
  auth,
  db,
  ensureUserProfile,
  handleFirestoreError,
  isAdminUser,
  OperationType,
} from './firebase';

const LOCAL_WORLDS_KEY = 'genesis_world_saves_v1';
const LOCAL_SETTINGS_KEY = 'genesis_world_settings_v1';

export interface MemberProfileSummary {
  uid: string;
  displayName: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AdminWorldSummary extends WorldSummary {
  ownerId: string;
  ownerName: string;
}

interface LocalSavedEntry {
  id: string;
  name: string;
  seed: number;
  archetype: WorldState['archetype'];
  width: number;
  height: number;
  year: number;
  season: WorldState['season'];
  seasonProgress: number;
  terrainRle: string;
  counters: WorldState['counters'];
  citizens: WorldState['citizens'];
  villages: WorldState['villages'];
  civilizations: WorldState['civilizations'];
  animals: WorldState['animals'];
  events: WorldState['events'];
  milestones: WorldState['milestones'];
  genealogy: WorldState['genealogy'];
  createdAtIso: string;
  updatedAtIso: string;
}

function readLocalMap(): Record<string, LocalSavedEntry> {
  try {
    const raw = localStorage.getItem(LOCAL_WORLDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LocalSavedEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalMap(map: Record<string, LocalSavedEntry>): void {
  try {
    localStorage.setItem(LOCAL_WORLDS_KEY, JSON.stringify(map));
  } catch (err) {
    console.warn('LocalStorage write skipped:', err);
  }
}

export function getOfflineStorageStats(): { worldCount: number; approxKb: number } {
  try {
    const raw = localStorage.getItem(LOCAL_WORLDS_KEY) || '';
    const map = readLocalMap();
    return {
      worldCount: Object.keys(map).length,
      approxKb: Math.max(0, Math.round((raw.length * 2) / 1024)),
    };
  } catch {
    return { worldCount: 0, approxKb: 0 };
  }
}

export function loadSettings(): GameSettings {
  const defaults: GameSettings = {
    showBorders: true,
    showLabels: true,
    showClouds: true,
    showGrid: false,
    sfxEnabled: true,
    sfxVolume: 0.35,
    autoSave: true,
  };
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...(JSON.parse(raw) as Partial<GameSettings>) };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

function saveWorldLocally(world: WorldState): void {
  const map = readLocalMap();
  const payload = serializeWorldForFirestore(world, world.ownerId || 'local');
  map[world.id] = {
    id: world.id,
    name: payload.name,
    seed: payload.seed,
    archetype: payload.archetype,
    width: payload.width,
    height: payload.height,
    year: payload.year,
    season: payload.season,
    seasonProgress: payload.seasonProgress,
    terrainRle: encodeTilesRle(world.tiles),
    counters: payload.counters,
    citizens: payload.citizens,
    villages: payload.villages,
    civilizations: payload.civilizations,
    animals: payload.animals,
    events: payload.events,
    milestones: payload.milestones,
    genealogy: payload.genealogy,
    createdAtIso: world.createdAtIso,
    updatedAtIso: world.updatedAtIso,
  };
  writeLocalMap(map);
}

/**
 * Saves world locally always (offline-first), and syncs to Firestore when online & signed in.
 * When Admin saves a member's world, it writes back to the original owner's path.
 */
export async function saveWorld(world: WorldState): Promise<{ source: 'cloud' | 'local'; updatedAtIso: string }> {
  const nowIso = new Date().toISOString();
  world.updatedAtIso = nowIso;

  // Always save a local copy first so offline play never loses progress
  saveWorldLocally(world);

  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  const user = auth.currentUser;
  if (isOnline && user && user.emailVerified) {
    const targetOwnerId =
      world.ownerId && world.ownerId !== 'local' && isAdminUser(user) ? world.ownerId : user.uid;

    if (targetOwnerId === user.uid) {
      await ensureUserProfile(user);
    }

    const colPath = `users/${targetOwnerId}/worlds/${world.id}`;
    const ref = doc(db, 'users', targetOwnerId, 'worlds', world.id);
    const payload = serializeWorldForFirestore(world, targetOwnerId);

    try {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        await updateDoc(ref, {
          name: payload.name,
          year: payload.year,
          season: payload.season,
          seasonProgress: payload.seasonProgress,
          population: payload.population,
          villageCount: payload.villageCount,
          civCount: payload.civCount,
          terrainRle: payload.terrainRle,
          counters: payload.counters,
          citizens: payload.citizens,
          villages: payload.villages,
          civilizations: payload.civilizations,
          animals: payload.animals,
          events: payload.events,
          milestones: payload.milestones,
          genealogy: payload.genealogy,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      world.ownerId = targetOwnerId;
      return { source: 'cloud', updatedAtIso: nowIso };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, colPath);
    }
  }

  return { source: 'local', updatedAtIso: nowIso };
}

export async function listSavedWorlds(): Promise<WorldSummary[]> {
  const results: WorldSummary[] = [];
  const seenIds = new Set<string>();

  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  const user = auth.currentUser;
  if (isOnline && user && user.emailVerified) {
    const path = `users/${user.uid}/worlds`;
    try {
      const q = query(
        collection(db, 'users', user.uid, 'worlds'),
        where('ownerId', '==', user.uid),
        limit(30)
      );
      const snap = await getDocs(q);
      for (const docSnap of snap.docs) {
        const d = docSnap.data();
        const createdAtIso =
          d.createdAt instanceof Timestamp ? d.createdAt.toDate().toISOString() : new Date().toISOString();
        const updatedAtIso =
          d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : new Date().toISOString();
        results.push({
          id: String(d.worldId ?? docSnap.id),
          name: String(d.name ?? 'Monde sans nom'),
          seed: Number(d.seed ?? 0),
          archetype: d.archetype ?? 'continents',
          width: Number(d.width ?? 64),
          height: Number(d.height ?? 44),
          year: Number(d.year ?? 1),
          season: d.season ?? 'Printemps',
          population: Number(d.population ?? 0),
          villageCount: Number(d.villageCount ?? 0),
          civCount: Number(d.civCount ?? 0),
          source: 'cloud',
          createdAtIso,
          updatedAtIso,
        });
        seenIds.add(String(d.worldId ?? docSnap.id));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  const localMap = readLocalMap();
  for (const entry of Object.values(localMap)) {
    if (seenIds.has(entry.id)) continue;
    results.push({
      id: entry.id,
      name: entry.name,
      seed: entry.seed,
      archetype: entry.archetype,
      width: entry.width,
      height: entry.height,
      year: entry.year,
      season: entry.season,
      population: entry.citizens.filter((c) => c.alive).length,
      villageCount: entry.villages.length,
      civCount: entry.civilizations.length,
      source: 'local',
      createdAtIso: entry.createdAtIso,
      updatedAtIso: entry.updatedAtIso,
    });
  }

  return results.sort((a, b) => Date.parse(b.updatedAtIso) - Date.parse(a.updatedAtIso));
}

export async function loadWorldById(
  worldId: string,
  source: 'cloud' | 'local',
  ownerUidOverride?: string
): Promise<WorldState | null> {
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  const user = auth.currentUser;
  const targetOwnerUid = ownerUidOverride && isAdminUser(user) ? ownerUidOverride : user?.uid;

  if (source === 'cloud' && isOnline && user && targetOwnerUid && user.emailVerified) {
    const path = `users/${targetOwnerUid}/worlds/${worldId}`;
    try {
      const snap = await getDoc(doc(db, 'users', targetOwnerUid, 'worlds', worldId));
      if (!snap.exists()) return null;
      const d = snap.data();
      const width = Number(d.width ?? 64);
      const height = Number(d.height ?? 44);
      const createdAtIso =
        d.createdAt instanceof Timestamp ? d.createdAt.toDate().toISOString() : new Date().toISOString();
      const updatedAtIso =
        d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : new Date().toISOString();

      const world: WorldState = {
        id: String(d.worldId ?? worldId),
        name: String(d.name ?? 'Monde'),
        seed: Number(d.seed ?? 1),
        archetype: d.archetype ?? 'continents',
        width,
        height,
        year: Number(d.year ?? 1),
        season: d.season ?? 'Printemps',
        seasonProgress: Number(d.seasonProgress ?? 0),
        tiles: decodeTilesRle(String(d.terrainRle ?? ''), width, height),
        citizens: Array.isArray(d.citizens) ? d.citizens : [],
        villages: Array.isArray(d.villages) ? d.villages : [],
        civilizations: Array.isArray(d.civilizations) ? d.civilizations : [],
        animals: Array.isArray(d.animals) ? d.animals : [],
        events: Array.isArray(d.events) ? d.events : [],
        milestones: Array.isArray(d.milestones) ? d.milestones : [],
        genealogy: Array.isArray(d.genealogy) ? d.genealogy : [],
        counters: d.counters,
        createdAtIso,
        updatedAtIso,
        ownerId: targetOwnerUid,
      };
      rebuildTileOwnership(world);
      return world;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  const entry = readLocalMap()[worldId];
  if (!entry) return null;
  const world: WorldState = {
    id: entry.id,
    name: entry.name,
    seed: entry.seed,
    archetype: entry.archetype,
    width: entry.width,
    height: entry.height,
    year: entry.year,
    season: entry.season,
    seasonProgress: entry.seasonProgress,
    tiles: decodeTilesRle(entry.terrainRle, entry.width, entry.height),
    citizens: entry.citizens,
    villages: entry.villages,
    civilizations: entry.civilizations,
    animals: entry.animals,
    events: entry.events,
    milestones: entry.milestones,
    genealogy: entry.genealogy,
    counters: entry.counters,
    createdAtIso: entry.createdAtIso,
    updatedAtIso: entry.updatedAtIso,
  };
  rebuildTileOwnership(world);
  return world;
}

export async function deleteSavedWorld(
  worldId: string,
  source: 'cloud' | 'local',
  ownerUidOverride?: string
): Promise<void> {
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  const user = auth.currentUser;
  const targetOwnerUid = ownerUidOverride && isAdminUser(user) ? ownerUidOverride : user?.uid;

  if (source === 'cloud' && isOnline && user && targetOwnerUid && user.emailVerified) {
    const path = `users/${targetOwnerUid}/worlds/${worldId}`;
    try {
      await deleteDoc(doc(db, 'users', targetOwnerUid, 'worlds', worldId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
  const map = readLocalMap();
  delete map[worldId];
  writeLocalMap(map);
}

/** Admin-only: List all registered members */
export async function listAllMembersAdmin(): Promise<MemberProfileSummary[]> {
  const user = auth.currentUser;
  if (!isAdminUser(user)) {
    throw new Error('Accès réservé à l’administrateur vérifié.');
  }
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        uid: String(d.uid ?? docSnap.id),
        displayName: String(d.displayName ?? 'Créateur'),
        createdAtIso: d.createdAt instanceof Timestamp ? d.createdAt.toDate().toISOString() : '',
        updatedAtIso: d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/** Admin-only: List all worlds across every member using collectionGroup */
export async function listAllWorldsAdmin(): Promise<AdminWorldSummary[]> {
  const user = auth.currentUser;
  if (!isAdminUser(user)) {
    throw new Error('Accès réservé à l’administrateur vérifié.');
  }
  const members = await listAllMembersAdmin();
  const memberNameMap = new Map<string, string>(members.map((m) => [m.uid, m.displayName]));

  const path = 'worlds (collectionGroup)';
  try {
    const q = query(collectionGroup(db, 'worlds'), limit(100));
    const snap = await getDocs(q);
    const list: AdminWorldSummary[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const ownerId = String(d.ownerId ?? docSnap.ref.parent.parent?.id ?? 'unknown');
      return {
        id: String(d.worldId ?? docSnap.id),
        ownerId,
        ownerName: memberNameMap.get(ownerId) || ownerId.slice(0, 10),
        name: String(d.name ?? 'Monde sans nom'),
        seed: Number(d.seed ?? 0),
        archetype: d.archetype ?? 'continents',
        width: Number(d.width ?? 64),
        height: Number(d.height ?? 44),
        year: Number(d.year ?? 1),
        season: d.season ?? 'Printemps',
        population: Number(d.population ?? 0),
        villageCount: Number(d.villageCount ?? 0),
        civCount: Number(d.civCount ?? 0),
        source: 'cloud',
        createdAtIso: d.createdAt instanceof Timestamp ? d.createdAt.toDate().toISOString() : new Date().toISOString(),
        updatedAtIso: d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
    return list.sort((a, b) => Date.parse(b.updatedAtIso) - Date.parse(a.updatedAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/** Portable JSON backup download for a single world (offline safe) */
export function downloadWorldBackupJson(world: WorldState): void {
  const payload = serializeWorldForFirestore(world, world.ownerId || 'local');
  const exportData = {
    format: 'genesis-world-backup-v1',
    exportedAt: new Date().toISOString(),
    worlds: [
      {
        ...payload,
        createdAtIso: world.createdAtIso,
        updatedAtIso: world.updatedAtIso,
      },
    ],
  };
  triggerJsonDownload(
    exportData,
    `genesis-${world.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-an${Math.floor(world.year)}.json`
  );
}

/** Portable JSON backup download containing all local saved worlds */
export function downloadAllLocalBackupsJson(): number {
  const entries = Object.values(readLocalMap());
  if (entries.length === 0) return 0;
  const exportData = {
    format: 'genesis-world-backup-v1',
    exportedAt: new Date().toISOString(),
    worlds: entries.map((e) => ({
      worldId: e.id,
      ...e,
    })),
  };
  triggerJsonDownload(exportData, `genesis-world-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`);
  return entries.length;
}

function triggerJsonDownload(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Validates and imports a portable Genesis World JSON backup into local storage */
export async function importWorldBackupFile(file: File): Promise<{ imported: number; firstWorldId: string | null }> {
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Fichier de sauvegarde trop volumineux (max 15 Mo).');
  }
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Format JSON invalide.');
  }

  const root = parsed as { format?: string; worlds?: unknown[] };
  if (root?.format !== 'genesis-world-backup-v1' || !Array.isArray(root.worlds) || root.worlds.length === 0) {
    throw new Error('Ce fichier n’est pas une sauvegarde valide de Genesis World.');
  }

  const localMap = readLocalMap();
  let imported = 0;
  let firstWorldId: string | null = null;

  for (const raw of root.worlds.slice(0, 30)) {
    const w = raw as Record<string, unknown>;
    const rawId = String(w.worldId ?? w.id ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const id = rawId || `imp_${Date.now().toString(36)}_${imported}`;
    const width = Number(w.width);
    const height = Number(w.height);
    const terrainRle = typeof w.terrainRle === 'string' ? w.terrainRle : '';
    if (!terrainRle || !Number.isFinite(width) || !Number.isFinite(height) || width < 24 || width > 128 || height < 24 || height > 96) {
      continue;
    }

    const entry: LocalSavedEntry = {
      id,
      name: String(w.name ?? 'Monde importé').slice(0, 80),
      seed: Number(w.seed) || 1,
      archetype:
        w.archetype === 'archipelago' || w.archetype === 'pangaea' || w.archetype === 'oceanic'
          ? w.archetype
          : 'continents',
      width,
      height,
      year: Math.max(1, Number(w.year) || 1),
      season:
        w.season === 'Été' || w.season === 'Automne' || w.season === 'Hiver'
          ? w.season
          : 'Printemps',
      seasonProgress: Math.max(0, Math.min(1, Number(w.seasonProgress) || 0)),
      terrainRle,
      counters: (w.counters as WorldState['counters']) ?? {
        citizenSeq: 0, villageSeq: 0, civSeq: 0, animalSeq: 0, eventSeq: 0, milestoneSeq: 0,
        totalBirths: 0, totalDeaths: 0, totalMarriages: 0, totalWars: 0,
        lastCycle50: 0, lastCycle200: 0, lastCycle500: 0, lastCycle1000: 0,
      },
      citizens: Array.isArray(w.citizens) ? (w.citizens as WorldState['citizens']).slice(0, 350) : [],
      villages: Array.isArray(w.villages) ? (w.villages as WorldState['villages']).slice(0, 80) : [],
      civilizations: Array.isArray(w.civilizations) ? (w.civilizations as WorldState['civilizations']).slice(0, 32) : [],
      animals: Array.isArray(w.animals) ? (w.animals as WorldState['animals']).slice(0, 180) : [],
      events: Array.isArray(w.events) ? (w.events as WorldState['events']).slice(0, 120) : [],
      milestones: Array.isArray(w.milestones) ? (w.milestones as WorldState['milestones']).slice(0, 80) : [],
      genealogy: Array.isArray(w.genealogy) ? (w.genealogy as WorldState['genealogy']).slice(0, 300) : [],
      createdAtIso: typeof w.createdAtIso === 'string' ? w.createdAtIso : new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    };
    localMap[id] = entry;
    if (!firstWorldId) firstWorldId = id;
    imported++;
  }

  if (imported === 0) {
    throw new Error('Aucun monde valide trouvé dans le fichier.');
  }

  writeLocalMap(localMap);
  return { imported, firstWorldId };
}
