import type { BiomeType, ClimateType, TileData, WorldState } from '../types/world.ts';

const BIOME_CODES: Record<BiomeType, string> = {
  deep_ocean: 'D',
  ocean: 'O',
  coast: 'C',
  plains: 'P',
  forest: 'F',
  desert: 'S',
  mountain: 'M',
  snow_peak: 'N',
  river: 'R',
  lake: 'L',
  swamp: 'W',
  volcano: 'V',
};

const CODE_TO_BIOME: Record<string, BiomeType> = {
  D: 'deep_ocean',
  O: 'ocean',
  C: 'coast',
  P: 'plains',
  F: 'forest',
  S: 'desert',
  M: 'mountain',
  N: 'snow_peak',
  R: 'river',
  L: 'lake',
  W: 'swamp',
  V: 'volcano',
};

const CLIMATE_CODES: Record<ClimateType, string> = {
  polar: 'p',
  temperate: 't',
  arid: 'a',
  tropical: 'r',
};

const CODE_TO_CLIMATE: Record<string, ClimateType> = {
  p: 'polar',
  t: 'temperate',
  a: 'arid',
  r: 'tropical',
};

/**
 * Compact Run-Length Encoding for tiles (biome + climate + variant).
 * Keeps a 64x48 map around 2-6 KB so Firestore documents remain very small.
 */
export function encodeTilesRle(tiles: TileData[]): string {
  if (tiles.length === 0) return '';
  const parts: string[] = [];
  let prevToken = `${BIOME_CODES[tiles[0].biome]}${CLIMATE_CODES[tiles[0].climate]}${tiles[0].variant}`;
  let count = 1;

  for (let i = 1; i < tiles.length; i++) {
    const t = tiles[i];
    const token = `${BIOME_CODES[t.biome]}${CLIMATE_CODES[t.climate]}${t.variant}`;
    if (token === prevToken) {
      count++;
    } else {
      parts.push(count > 1 ? `${prevToken}${count}` : prevToken);
      prevToken = token;
      count = 1;
    }
  }
  parts.push(count > 1 ? `${prevToken}${count}` : prevToken);
  return parts.join(',');
}

export function decodeTilesRle(rle: string, width: number, height: number): TileData[] {
  const tiles: TileData[] = new Array(width * height);
  const runs = rle.split(',');
  let idx = 0;

  for (const run of runs) {
    if (!run || run.length < 3) continue;
    const biome = CODE_TO_BIOME[run[0]] ?? 'ocean';
    const climate = CODE_TO_CLIMATE[run[1]] ?? 'temperate';
    const variant = Number(run[2]) || 0;
    const count = run.length > 3 ? Number(run.slice(3)) || 1 : 1;

    for (let c = 0; c < count && idx < width * height; c++) {
      const x = idx % width;
      const y = Math.floor(idx / width);
      const elevation =
        biome === 'deep_ocean' ? 0.2 :
        biome === 'ocean' ? 0.36 :
        biome === 'coast' ? 0.45 :
        biome === 'mountain' ? 0.78 :
        biome === 'snow_peak' ? 0.89 :
        biome === 'volcano' ? 0.92 :
        biome === 'river' || biome === 'lake' ? 0.48 : 0.56;

      tiles[idx] = {
        x,
        y,
        biome,
        climate,
        elevation,
        moisture: biome === 'desert' ? 0.2 : biome === 'swamp' || biome === 'forest' ? 0.75 : 0.5,
        fertility: biome === 'plains' ? 0.85 : biome === 'forest' ? 0.72 : biome === 'coast' ? 0.65 : 0.2,
        variant: variant % 4,
        ownerCivId: null,
        villageId: null,
        resourceWood: biome === 'forest' ? 10 : biome === 'plains' ? 2 : 0,
        resourceFood: biome === 'plains' ? 8 : biome === 'coast' ? 7 : biome === 'forest' ? 5 : 1,
        resourceStone: biome === 'mountain' ? 12 : biome === 'volcano' ? 16 : 0,
      };
      idx++;
    }
  }

  // Fallback guard for truncated RLE
  while (idx < width * height) {
    const x = idx % width;
    const y = Math.floor(idx / width);
    tiles[idx] = {
      x,
      y,
      biome: 'ocean',
      climate: 'temperate',
      elevation: 0.35,
      moisture: 0.5,
      fertility: 0,
      variant: 0,
      ownerCivId: null,
      villageId: null,
      resourceWood: 0,
      resourceFood: 0,
      resourceStone: 0,
    };
    idx++;
  }

  return tiles;
}

/** Rebuilds tile ownership and village references after deserialization */
export function rebuildTileOwnership(world: WorldState): void {
  for (const t of world.tiles) {
    t.ownerCivId = null;
    t.villageId = null;
  }
  for (const village of world.villages) {
    const r = Math.ceil(village.radius);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > village.radius * village.radius) continue;
        const tx = Math.floor(village.x) + dx;
        const ty = Math.floor(village.y) + dy;
        if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) continue;
        const tile = world.tiles[ty * world.width + tx];
        if (tile.biome !== 'deep_ocean') {
          tile.ownerCivId = village.civId;
          tile.villageId = village.id;
        }
      }
    }
  }
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

/** Native Firestore document shape (no JSON strings, strictly bounded, no undefined values) */
export function serializeWorldForFirestore(world: WorldState, ownerId: string) {
  const livingCitizens = world.citizens.filter((c) => c.alive).slice(-320);
  const compactCitizens = livingCitizens.map((c) => ({
    ...c,
    memories: c.memories.slice(-8),
    personalHistory: c.personalHistory.slice(-10),
    childIds: c.childIds.slice(-12),
    friendIds: c.friendIds.slice(-8),
  }));

  const compactVillages = world.villages.slice(0, 80).map((v) => ({
    ...v,
    populationIds: v.populationIds.slice(0, 120),
  }));

  const compactCivs = world.civilizations.slice(0, 32).map((civ) => ({
    ...civ,
    unlockedTechs: civ.unlockedTechs.slice(-20),
    electionHistory: civ.electionHistory.slice(-8),
    populationHistory: civ.populationHistory.slice(-24),
  }));

  return stripUndefined({
    worldId: world.id,
    ownerId,
    name: world.name.slice(0, 80),
    seed: world.seed,
    archetype: world.archetype,
    width: world.width,
    height: world.height,
    year: Number(world.year.toFixed(2)),
    season: world.season,
    seasonProgress: Math.max(0, Math.min(1, Number(world.seasonProgress.toFixed(4)))),
    population: livingCitizens.length,
    villageCount: compactVillages.length,
    civCount: compactCivs.length,
    schemaVersion: 1,
    terrainRle: encodeTilesRle(world.tiles),
    counters: world.counters,
    citizens: compactCitizens,
    villages: compactVillages,
    civilizations: compactCivs,
    animals: world.animals.slice(0, 160),
    events: world.events.slice(-100),
    milestones: world.milestones.slice(-60),
    genealogy: world.genealogy.slice(-280),
  });
}
