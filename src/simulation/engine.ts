import type {
  Animal,
  AnimalSpecies,
  BiomeType,
  Citizen,
  Civilization,
  CreatorTool,
  CycleMilestone,
  EraStage,
  GenealogyNode,
  GovernmentType,
  Profession,
  ReconnectionReport,
  Season,
  SettlementTier,
  TileData,
  Village,
  WorldConfig,
  WorldEvent,
  WorldState,
} from '../types/world.ts';
import { generateMapTiles, isLandBiome, isWalkableBiome, isWaterBiome } from './mapGenerator.ts';
import {
  AMBITIONS,
  CLOAK_COLORS,
  ELECTION_PROGRAMS,
  generateCitizenName,
  generateCivProfile,
  generateFamilyName,
  generateVillageName,
  HAIR_COLORS,
  OPINIONS,
  PARTY_NAMES,
  PERSONALITY_TRAITS,
  SKIN_TONES,
  TECH_TREE,
  TUNIC_COLORS,
} from './names.ts';
import { createRng, pickOne, randRange } from './rng.ts';
import { rebuildTileOwnership } from './serialization.ts';

const SEASONS: Season[] = ['Printemps', 'Été', 'Automne', 'Hiver'];

const ERA_ORDER: EraStage[] = [
  'Âge de la Pierre',
  'Âge du Bronze',
  'Âge du Fer',
  'Âge Médiéval',
  'Renaissance',
  'Ère Industrielle',
  'Ère Moderne',
  'Ère Spatiale',
];

const GOVERNMENT_TYPES: GovernmentType[] = [
  'Tribale',
  'Monarchie',
  'République',
  'Démocratie',
  'Empire',
  'Dictature',
  'Fédération',
  'Gouvernement militaire',
];

const MAX_ACTIVE_CITIZENS = 220;
const MAX_ACTIVE_ANIMALS = 90;
const MAX_EVENTS = 110;
const MAX_GENEALOGY = 260;

/** Lightweight runtime PRNG seeded from world state counters */
function worldRng(world: WorldState, salt = 0): () => number {
  const s =
    (world.seed ^
      ((Math.floor(world.year * 100) + 1) * 2654435761) ^
      (world.counters.citizenSeq * 40503) ^
      (world.counters.eventSeq * 12289) ^
      salt) >>>
    0;
  return createRng(s || 1337);
}

export function getTileAt(world: WorldState, x: number, y: number): TileData | null {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || iy < 0 || ix >= world.width || iy >= world.height) return null;
  return world.tiles[iy * world.width + ix] ?? null;
}

export function findWalkableSpotNear(
  world: WorldState,
  cx: number,
  cy: number,
  radius: number,
  rng: () => number
): { x: number; y: number } | null {
  for (let i = 0; i < 24; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = rng() * radius;
    const tx = Math.floor(cx + Math.cos(angle) * dist);
    const ty = Math.floor(cy + Math.sin(angle) * dist);
    const tile = getTileAt(world, tx, ty);
    if (tile && isWalkableBiome(tile.biome)) {
      return { x: tx + 0.5, y: ty + 0.5 };
    }
  }
  return null;
}

function addEvent(
  world: WorldState,
  type: WorldEvent['type'],
  title: string,
  description: string,
  importance: 1 | 2 | 3,
  refs?: { civId?: string; villageId?: string; citizenId?: string }
): WorldEvent {
  world.counters.eventSeq++;
  const evt: WorldEvent = {
    id: `evt_${world.counters.eventSeq}`,
    year: Math.floor(world.year),
    season: world.season,
    type,
    title,
    description,
    importance,
    civId: refs?.civId,
    villageId: refs?.villageId,
    citizenId: refs?.citizenId,
  };
  world.events.push(evt);
  if (world.events.length > MAX_EVENTS) {
    // Keep major events longer
    const minorIdx = world.events.findIndex((e) => e.importance === 1);
    if (minorIdx >= 0) world.events.splice(minorIdx, 1);
    else world.events.shift();
  }
  return evt;
}

function recordGenealogy(world: WorldState, c: Citizen): void {
  const existing = world.genealogy.find((g) => g.id === c.id);
  const node: GenealogyNode = {
    id: c.id,
    name: c.name,
    familyName: c.familyName,
    generation: c.generation,
    birthYear: c.birthYear,
    deathYear: c.deathYear,
    fatherId: c.fatherId,
    motherId: c.motherId,
    spouseId: c.spouseId,
    profession: c.profession,
    civId: c.civId,
    isLeader: c.isLeader,
    alive: c.alive,
  };
  if (existing) {
    Object.assign(existing, node);
  } else {
    world.genealogy.push(node);
    if (world.genealogy.length > MAX_GENEALOGY) {
      // Remove oldest non-leader deceased nodes first
      const dropIdx = world.genealogy.findIndex((g) => !g.alive && !g.isLeader);
      if (dropIdx >= 0) world.genealogy.splice(dropIdx, 1);
      else world.genealogy.shift();
    }
  }
}

export function createCitizen(
  world: WorldState,
  x: number,
  y: number,
  rng: () => number,
  opts?: {
    age?: number;
    familyName?: string;
    fatherId?: string | null;
    motherId?: string | null;
    generation?: number;
    villageId?: string | null;
    civId?: string | null;
    profession?: Profession;
  }
): Citizen {
  world.counters.citizenSeq++;
  const gender: 'F' | 'M' = rng() < 0.5 ? 'F' : 'M';
  const name = generateCitizenName(gender, rng);
  const familyName = opts?.familyName ?? generateFamilyName(rng);
  const age = opts?.age ?? Math.floor(randRange(18, 34, rng));
  const birthYear = Math.floor(world.year - age);

  const t1 = pickOne(PERSONALITY_TRAITS, rng);
  let t2 = pickOne(PERSONALITY_TRAITS, rng);
  if (t2 === t1) t2 = PERSONALITY_TRAITS[(PERSONALITY_TRAITS.indexOf(t1) + 1) % PERSONALITY_TRAITS.length];

  const profession: Profession =
    opts?.profession ??
    (age < 14
      ? 'Enfant'
      : pickOne(['Cueilleur', 'Fermier', 'Bûcheron', 'Bâtisseur', 'Artisan', 'Savant'] as const, rng));

  const citizen: Citizen = {
    id: `cit_${world.counters.citizenSeq}`,
    name,
    familyName,
    age,
    lifeExpectancy: Math.floor(randRange(62, 84, rng)),
    alive: true,
    x,
    y,
    targetX: x,
    targetY: y,
    vx: 0,
    vy: 0,
    speed: randRange(1.05, 1.45, rng),
    facing: rng() < 0.5 ? 'left' : 'right',
    action: 'idle',
    actionTimer: randRange(0.4, 2.0, rng),
    health: 100,
    energy: Math.floor(randRange(75, 100, rng)),
    hunger: Math.floor(randRange(75, 100, rng)),
    happiness: Math.floor(randRange(68, 92, rng)),
    profession,
    personality: [t1, t2],
    ambition: pickOne(AMBITIONS, rng),
    emotion: 'Serein',
    opinion: pickOne(OPINIONS, rng),
    appearance: {
      skinTone: pickOne(SKIN_TONES, rng),
      hairColor: pickOne(HAIR_COLORS, rng),
      tunicColor: pickOne(TUNIC_COLORS, rng),
      cloakColor: pickOne(CLOAK_COLORS, rng),
      gender,
      style: Math.floor(rng() * 3),
    },
    skills: {
      gathering: Math.floor(randRange(1, 5, rng)),
      building: Math.floor(randRange(1, 5, rng)),
      farming: Math.floor(randRange(1, 5, rng)),
      craft: Math.floor(randRange(1, 5, rng)),
      combat: Math.floor(randRange(1, 4, rng)),
      knowledge: Math.floor(randRange(1, 5, rng)),
      leadership: Math.floor(randRange(1, 5, rng)),
    },
    villageId: opts?.villageId ?? null,
    civId: opts?.civId ?? null,
    spouseId: null,
    fatherId: opts?.fatherId ?? null,
    motherId: opts?.motherId ?? null,
    childIds: [],
    friendIds: [],
    birthYear,
    deathYear: null,
    generation: opts?.generation ?? 1,
    memories: [
      {
        year: Math.floor(world.year),
        text: opts?.fatherId
          ? `Né au sein de la famille ${familyName}.`
          : `Arrivé sur ces terres en l’an ${Math.floor(world.year)}.`,
      },
    ],
    personalHistory: [
      opts?.fatherId
        ? `An ${Math.floor(world.year)} : Naissance dans la lignée ${familyName}.`
        : `An ${Math.floor(world.year)} : Premiers pas en tant que ${profession.toLowerCase()}.`,
    ],
    isLeader: false,
    controlledByPlayer: false,
    reproCooldown: randRange(4, 10, rng),
  };

  world.citizens.push(citizen);
  recordGenealogy(world, citizen);
  return citizen;
}

export function createAnimal(
  world: WorldState,
  x: number,
  y: number,
  species: AnimalSpecies,
  rng: () => number
): Animal {
  world.counters.animalSeq++;
  const animal: Animal = {
    id: `ani_${world.counters.animalSeq}`,
    species,
    x,
    y,
    targetX: x,
    targetY: y,
    facing: rng() < 0.5 ? 'left' : 'right',
    health: species === 'wolf' ? 75 : 50,
    moveTimer: randRange(1, 4, rng),
  };
  world.animals.push(animal);
  return animal;
}

function createCivilization(
  world: WorldState,
  founder: Citizen,
  rng: () => number
): Civilization {
  world.counters.civSeq++;
  const profile = generateCivProfile(world.counters.civSeq, rng);
  const civ: Civilization = {
    id: `civ_${world.counters.civSeq}`,
    name: profile.name,
    color: profile.color,
    bannerSymbol: profile.bannerSymbol,
    motto: profile.motto,
    foundedYear: Math.floor(world.year),
    capitalVillageId: null,
    leaderId: founder.id,
    government: 'Tribale',
    era: 'Âge de la Pierre',
    techPoints: 5,
    unlockedTechs: [],
    languageName: profile.languageName,
    religionName: profile.religionName,
    cultureTrait: profile.cultureTrait,
    economyGold: 50,
    inflationRate: 1.5,
    taxRate: 10,
    publicDebt: 0,
    militaryPower: 12,
    warWithCivIds: [],
    alliedCivIds: [],
    lastElectionYear: Math.floor(world.year),
    electionHistory: [],
    populationHistory: [1],
  };
  world.civilizations.push(civ);
  return civ;
}

export function foundVillageAt(
  world: WorldState,
  x: number,
  y: number,
  founder: Citizen,
  rng: () => number,
  forcedCivId?: string
): Village {
  let civ = forcedCivId ? world.civilizations.find((c) => c.id === forcedCivId) : undefined;
  if (!civ) {
    civ = createCivilization(world, founder, rng);
  }

  world.counters.villageSeq++;
  const villageName = generateVillageName(world.counters.villageSeq, rng);
  const isCapital = !civ.capitalVillageId;

  const village: Village = {
    id: `vil_${world.counters.villageSeq}`,
    name: villageName,
    civId: civ.id,
    founderId: founder.id,
    leaderId: founder.id,
    x,
    y,
    radius: 3.2,
    tier: 'Campement',
    foundedYear: Math.floor(world.year),
    populationIds: [founder.id],
    resources: { food: 45, wood: 35, stone: 15, gold: 20 },
    buildings: { huts: 1, farms: 0, workshops: 0, granaries: 0, walls: 0, academy: 0, monument: 0 },
    isCapital,
    culture: civ.cultureTrait,
    morale: 82,
    defense: 10,
  };

  if (isCapital) {
    civ.capitalVillageId = village.id;
  }

  founder.villageId = village.id;
  founder.civId = civ.id;
  founder.isLeader = true;
  founder.profession = 'Chef';
  founder.memories.push({ year: Math.floor(world.year), text: `A fondé ${villageName}.` });
  founder.personalHistory.push(`An ${Math.floor(world.year)} : Fondation de ${villageName}.`);
  recordGenealogy(world, founder);

  // Recruit nearby unattached citizens
  for (const c of world.citizens) {
    if (!c.alive || c.villageId) continue;
    const dist = Math.hypot(c.x - x, c.y - y);
    if (dist <= 6.5) {
      c.villageId = village.id;
      c.civId = civ.id;
      village.populationIds.push(c.id);
    }
  }

  world.villages.push(village);
  paintTerritory(world, village);

  addEvent(
    world,
    'foundation',
    `Fondation de ${villageName}`,
    `${founder.name} ${founder.familyName} établit ${villageName} pour ${civ.name}.`,
    3,
    { civId: civ.id, villageId: village.id, citizenId: founder.id }
  );

  return village;
}

function paintTerritory(world: WorldState, village: Village): void {
  const r = Math.ceil(village.radius);
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > village.radius * village.radius) continue;
      const tile = getTileAt(world, Math.floor(village.x) + dx, Math.floor(village.y) + dy);
      if (tile && tile.biome !== 'deep_ocean') {
        if (!tile.ownerCivId || tile.villageId === village.id) {
          tile.ownerCivId = village.civId;
          tile.villageId = village.id;
        }
      }
    }
  }
}

export function createInitialWorld(config: WorldConfig, worldId?: string): WorldState {
  const tiles = generateMapTiles(config);
  const nowIso = new Date().toISOString();
  const id = worldId ?? `world_${config.seed.toString(36)}_${Date.now().toString(36).slice(-4)}`;

  const world: WorldState = {
    id,
    name: config.name.trim() || 'Terre Première',
    seed: config.seed,
    archetype: config.archetype,
    width: config.width,
    height: config.height,
    year: 1,
    season: 'Printemps',
    seasonProgress: 0,
    tiles,
    citizens: [],
    animals: [],
    villages: [],
    civilizations: [],
    events: [],
    milestones: [],
    genealogy: [],
    counters: {
      citizenSeq: 0,
      villageSeq: 0,
      civSeq: 0,
      animalSeq: 0,
      eventSeq: 0,
      milestoneSeq: 0,
      totalBirths: 0,
      totalDeaths: 0,
      totalMarriages: 0,
      totalWars: 0,
      lastCycle50: 0,
      lastCycle200: 0,
      lastCycle500: 0,
      lastCycle1000: 0,
    },
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  const rng = createRng(config.seed + 2026);
  const fertileTiles = world.tiles.filter(
    (t) =>
      (t.biome === 'plains' || t.biome === 'coast' || t.biome === 'forest') &&
      t.x >= 4 &&
      t.y >= 4 &&
      t.x < world.width - 4 &&
      t.y < world.height - 4
  );

  // Choose well-separated starting clusters (2 to 4 clusters depending on population)
  const clusterCount = Math.max(2, Math.min(4, Math.floor(config.initialPopulation / 7)));
  const clusters: TileData[] = [];
  for (let i = 0; i < fertileTiles.length && clusters.length < clusterCount; i++) {
    const candidate = pickOne(fertileTiles, rng);
    if (clusters.every((c) => Math.hypot(c.x - candidate.x, c.y - candidate.y) >= 12)) {
      clusters.push(candidate);
    }
  }
  if (clusters.length === 0 && fertileTiles.length > 0) {
    clusters.push(fertileTiles[Math.floor(fertileTiles.length / 2)]);
  }

  // Spawn initial citizens grouped near clusters so first villages emerge quickly
  const totalPop = Math.max(6, Math.min(60, config.initialPopulation));
  for (let i = 0; i < totalPop; i++) {
    const anchor = clusters[i % clusters.length];
    if (!anchor) break;
    const spot = findWalkableSpotNear(world, anchor.x + 0.5, anchor.y + 0.5, 4.2, rng) ?? {
      x: anchor.x + 0.5,
      y: anchor.y + 0.5,
    };
    const citizen = createCitizen(world, spot.x, spot.y, rng);
    // Found one starter settlement per cluster for immediate living feel
    if (i < clusters.length) {
      foundVillageAt(world, spot.x, spot.y, citizen, rng);
    }
  }

  // Assign nearby starters to each founding village
  for (const c of world.citizens) {
    if (c.villageId) continue;
    let closest: Village | null = null;
    let bestDist = Infinity;
    for (const v of world.villages) {
      const d = Math.hypot(v.x - c.x, v.y - c.y);
      if (d < bestDist) {
        bestDist = d;
        closest = v;
      }
    }
    if (closest && bestDist <= 8) {
      c.villageId = closest.id;
      c.civId = closest.civId;
      closest.populationIds.push(c.id);
    }
  }

  // Spawn wildlife
  const animalCount = Math.min(34, Math.max(12, Math.floor((config.width * config.height) / 95)));
  const landTiles = world.tiles.filter((t) => isWalkableBiome(t.biome));
  for (let i = 0; i < animalCount && landTiles.length > 0; i++) {
    const t = pickOne(landTiles, rng);
    const species: AnimalSpecies =
      t.biome === 'forest' && rng() < 0.25 ? 'wolf' : t.biome === 'plains' && rng() < 0.55 ? 'sheep' : 'deer';
    createAnimal(world, t.x + 0.5, t.y + 0.5, species, rng);
  }

  addEvent(
    world,
    'foundation',
    'L’aube du monde',
    `${world.name} prend vie avec ${world.citizens.length} habitants répartis en ${world.villages.length} communautés fondatrices.`,
    3
  );

  rebuildTileOwnership(world);
  return world;
}

/** Apply a creator tool at tile coordinates */
export function applyCreatorTool(
  world: WorldState,
  tool: CreatorTool,
  tileX: number,
  tileY: number,
  brushRadius: number
): { modified: boolean; spawnedId?: string } {
  const rng = worldRng(world, tileX * 131 + tileY * 977);
  const cx = Math.floor(tileX);
  const cy = Math.floor(tileY);
  if (cx < 0 || cy < 0 || cx >= world.width || cy >= world.height) {
    return { modified: false };
  }

  if (tool.startsWith('brush_')) {
    const biomeMap: Record<string, BiomeType> = {
      brush_ocean: 'ocean',
      brush_plains: 'plains',
      brush_forest: 'forest',
      brush_desert: 'desert',
      brush_mountain: 'mountain',
      brush_river: 'river',
      brush_swamp: 'swamp',
      brush_volcano: 'volcano',
    };
    const nextBiome = biomeMap[tool];
    if (!nextBiome) return { modified: false };

    let changed = false;
    const r = Math.max(0, Math.min(4, brushRadius - 1));
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r + 0.5) continue;
        const tile = getTileAt(world, cx + dx, cy + dy);
        if (!tile || tile.biome === nextBiome) continue;
        tile.biome = nextBiome;
        tile.elevation =
          nextBiome === 'ocean' ? 0.35 :
          nextBiome === 'mountain' ? 0.78 :
          nextBiome === 'volcano' ? 0.92 :
          nextBiome === 'river' ? 0.46 : 0.55;
        tile.fertility =
          nextBiome === 'plains' ? 0.85 :
          nextBiome === 'forest' ? 0.72 :
          nextBiome === 'swamp' ? 0.45 : 0.1;
        tile.resourceWood = nextBiome === 'forest' ? 10 : nextBiome === 'plains' ? 2 : 0;
        tile.resourceFood = nextBiome === 'plains' ? 8 : nextBiome === 'forest' ? 5 : 1;
        tile.resourceStone = nextBiome === 'mountain' ? 12 : nextBiome === 'volcano' ? 16 : 0;
        if (nextBiome === 'ocean') {
          tile.ownerCivId = null;
          tile.villageId = null;
        }
        changed = true;
      }
    }
    return { modified: changed };
  }

  if (tool === 'spawn_citizen') {
    const tile = getTileAt(world, cx, cy);
    if (!tile || isWaterBiome(tile.biome) || tile.biome === 'mountain' || tile.biome === 'snow_peak' || tile.biome === 'volcano') {
      return { modified: false };
    }
    if (world.citizens.filter((c) => c.alive).length >= MAX_ACTIVE_CITIZENS) {
      return { modified: false };
    }
    // Join nearest village within radius
    const nearVillage = world.villages.find((v) => Math.hypot(v.x - (cx + 0.5), v.y - (cy + 0.5)) <= 7.5);
    const citizen = createCitizen(world, cx + 0.5, cy + 0.5, rng, {
      villageId: nearVillage?.id ?? null,
      civId: nearVillage?.civId ?? null,
    });
    if (nearVillage) {
      nearVillage.populationIds.push(citizen.id);
    }
    addEvent(
      world,
      'creator',
      'Arrivée d’un habitant',
      `${citizen.name} ${citizen.familyName} apparaît sur les terres.`,
      1,
      { citizenId: citizen.id, villageId: nearVillage?.id, civId: nearVillage?.civId }
    );
    return { modified: true, spawnedId: citizen.id };
  }

  if (tool === 'spawn_animal') {
    const tile = getTileAt(world, cx, cy);
    if (!tile || !isWalkableBiome(tile.biome)) return { modified: false };
    if (world.animals.length >= MAX_ACTIVE_ANIMALS) return { modified: false };
    const species: AnimalSpecies = tile.biome === 'forest' ? (rng() < 0.35 ? 'wolf' : 'deer') : 'sheep';
    const animal = createAnimal(world, cx + 0.5, cy + 0.5, species, rng);
    return { modified: true, spawnedId: animal.id };
  }

  if (tool === 'spawn_village') {
    const tile = getTileAt(world, cx, cy);
    if (!tile || !isWalkableBiome(tile.biome)) return { modified: false };
    if (world.villages.some((v) => Math.hypot(v.x - (cx + 0.5), v.y - (cy + 0.5)) < 4.5)) {
      return { modified: false };
    }
    const founder = createCitizen(world, cx + 0.5, cy + 0.5, rng, { age: 25, profession: 'Chef' });
    const village = foundVillageAt(world, cx + 0.5, cy + 0.5, founder, rng);
    // Add 3 companions
    for (let i = 0; i < 3; i++) {
      const spot = findWalkableSpotNear(world, cx + 0.5, cy + 0.5, 2.5, rng);
      if (spot && world.citizens.filter((c) => c.alive).length < MAX_ACTIVE_CITIZENS) {
        const comp = createCitizen(world, spot.x, spot.y, rng, {
          villageId: village.id,
          civId: village.civId,
        });
        village.populationIds.push(comp.id);
      }
    }
    return { modified: true, spawnedId: village.id };
  }

  return { modified: false };
}

function updateVillageTier(village: Village): void {
  const pop = village.populationIds.length;
  let nextTier: SettlementTier = 'Campement';
  if (pop >= 32) nextTier = 'Métropole';
  else if (pop >= 20) nextTier = 'Cité-État';
  else if (pop >= 12) nextTier = 'Ville';
  else if (pop >= 5) nextTier = 'Village';

  village.tier = nextTier;
  village.radius =
    nextTier === 'Métropole' ? 6.5 :
    nextTier === 'Cité-État' ? 5.6 :
    nextTier === 'Ville' ? 4.8 :
    nextTier === 'Village' ? 4.0 : 3.2;
}

function runCycleCheck(world: WorldState, newMilestones: CycleMilestone[]): void {
  const currentYear = Math.floor(world.year);
  const intervals: (50 | 200 | 500 | 1000)[] = [50, 200, 500, 1000];
  const aliveCitizens = world.citizens.filter((c) => c.alive);
  const dominant = [...world.civilizations].sort(
    (a, b) =>
      world.citizens.filter((c) => c.alive && c.civId === b.id).length -
      world.citizens.filter((c) => c.alive && c.civId === a.id).length
  )[0];

  for (const interval of intervals) {
    const key = `lastCycle${interval}` as 'lastCycle50' | 'lastCycle200' | 'lastCycle500' | 'lastCycle1000';
    if (currentYear >= world.counters[key] + interval) {
      world.counters[key] = Math.floor(currentYear / interval) * interval;
      world.counters.milestoneSeq++;
      const rng = worldRng(world, interval * 31);

      let majorShift = 'Croissance continue des institutions et du commerce.';
      if (interval === 200 && world.civilizations.length > 0) {
        const chosen = pickOne(world.civilizations, rng);
        const targetGov = pickOne(GOVERNMENT_TYPES, rng);
        if (chosen.government !== targetGov) {
          chosen.government = targetGov;
          majorShift = `${chosen.name} adopte un régime de type ${targetGov}.`;
          addEvent(
            world,
            'politics',
            `Mutation politique majeure`,
            `${chosen.name} bascule vers une ${targetGov.toLowerCase()} lors du grand cycle de 200 ans.`,
            3,
            { civId: chosen.id }
          );
        } else {
          majorShift = `Âge d’or culturel et démographique mené par ${chosen.name}.`;
        }
      } else if (interval === 500) {
        majorShift = `Bilan semi-millénaire : ${world.villages.length} cités et ${aliveCitizens.length} âmes façonnent l’histoire.`;
      } else if (interval === 1000) {
        majorShift = `Bilan millénaire : une ère légendaire s’achève sous l’égide de ${dominant?.name ?? 'peuples libres'}.`;
      }

      const milestone: CycleMilestone = {
        id: `mil_${world.counters.milestoneSeq}`,
        year: currentYear,
        interval,
        title: `Bilan historique — Cycle de ${interval} ans`,
        summary: `En l’an ${currentYear}, ${aliveCitizens.length} habitants vivent dans ${world.villages.length} communautés (${world.civilizations.length} civilisations). Puissance dominante : ${dominant?.name ?? 'Aucune'}.`,
        dominantCivName: dominant?.name ?? 'Terres libres',
        totalPopulation: aliveCitizens.length,
        totalVillages: world.villages.length,
        majorShift,
      };
      world.milestones.push(milestone);
      if (world.milestones.length > 60) world.milestones.shift();
      newMilestones.push(milestone);

      addEvent(world, 'cycle', milestone.title, milestone.summary, 3);
    }
  }
}

function advanceYearLogic(world: WorldState, rng: () => number, newMilestones: CycleMilestone[]): { births: number; deaths: number; villagesFounded: number } {
  let births = 0;
  let deaths = 0;
  let villagesFounded = 0;
  const currentYear = Math.floor(world.year);

  const living = world.citizens.filter((c) => c.alive);
  const byId = new Map<string, Citizen>(world.citizens.map((c) => [c.id, c]));

  // 1. Aging, mortality, emotions, professions
  for (const c of living) {
    c.age += 1;
    c.reproCooldown = Math.max(0, c.reproCooldown - 1);

    if (c.age >= 14 && c.profession === 'Enfant') {
      c.profession = pickOne(['Cueilleur', 'Fermier', 'Bûcheron', 'Bâtisseur', 'Artisan', 'Savant', 'Garde'] as const, rng);
      c.memories.push({ year: currentYear, text: `Devient ${c.profession.toLowerCase()}.` });
      recordGenealogy(world, c);
    }
    if (c.age >= 60 && c.profession !== 'Chef' && c.profession !== 'Aîné') {
      c.profession = 'Aîné';
      recordGenealogy(world, c);
    }

    // Health check & mortality
    const mortalityRisk =
      c.age > c.lifeExpectancy ? 0.35 + (c.age - c.lifeExpectancy) * 0.08 :
      c.health <= 15 ? 0.25 : 0.004;

    if (rng() < mortalityRisk || c.health <= 0) {
      c.alive = false;
      c.deathYear = currentYear;
      c.health = 0;
      c.action = 'rest';
      c.memories.push({ year: currentYear, text: `S’est éteint paisiblement à ${c.age} ans.` });
      recordGenealogy(world, c);
      world.counters.totalDeaths++;
      deaths++;

      if (c.villageId) {
        const v = world.villages.find((vl) => vl.id === c.villageId);
        if (v) {
          v.populationIds = v.populationIds.filter((id) => id !== c.id);
          if (v.leaderId === c.id) {
            v.leaderId = v.populationIds[0] ?? null;
            const nextLeader = v.leaderId ? byId.get(v.leaderId) : undefined;
            if (nextLeader) {
              nextLeader.isLeader = true;
              nextLeader.profession = 'Chef';
              recordGenealogy(world, nextLeader);
            }
          }
        }
      }
      if (c.isLeader || deaths <= 2) {
        addEvent(
          world,
          'death',
          `Décès de ${c.name} ${c.familyName}`,
          `${c.name} s’est éteint à l’âge de ${c.age} ans${c.isLeader ? ' (Dirigeant)' : ''}.`,
          c.isLeader ? 2 : 1,
          { civId: c.civId ?? undefined, villageId: c.villageId ?? undefined, citizenId: c.id }
        );
      }
      continue;
    }

    // Occasional skill growth
    if (rng() < 0.22) {
      if (c.profession === 'Bâtisseur') c.skills.building = Math.min(10, c.skills.building + 1);
      else if (c.profession === 'Fermier') c.skills.farming = Math.min(10, c.skills.farming + 1);
      else if (c.profession === 'Savant') c.skills.knowledge = Math.min(10, c.skills.knowledge + 1);
      else if (c.profession === 'Garde') c.skills.combat = Math.min(10, c.skills.combat + 1);
      else if (c.profession === 'Chef') c.skills.leadership = Math.min(10, c.skills.leadership + 1);
      else c.skills.gathering = Math.min(10, c.skills.gathering + 1);
    }

    // Emotion update
    if (c.happiness > 82) c.emotion = rng() < 0.5 ? 'Joyeux' : 'Fier';
    else if (c.hunger < 35) c.emotion = 'Inquiet';
    else if (c.energy < 30) c.emotion = 'Fatigué';
    else if (c.personality.includes('Curieux') && rng() < 0.4) c.emotion = 'Curieux';
    else c.emotion = 'Serein';
  }

  // 2. Marriages & births
  const activeAdults = world.citizens.filter((c) => c.alive && c.age >= 18 && c.age <= 48);
  const currentPop = world.citizens.filter((c) => c.alive).length;

  for (const c of activeAdults) {
    if (!c.spouseId && rng() < 0.14) {
      const partner = activeAdults.find(
        (other) =>
          other.id !== c.id &&
          !other.spouseId &&
          other.villageId === c.villageId &&
          other.familyName !== c.familyName
      );
      if (partner) {
        c.spouseId = partner.id;
        partner.spouseId = c.id;
        c.happiness = Math.min(100, c.happiness + 12);
        partner.happiness = Math.min(100, partner.happiness + 12);
        c.memories.push({ year: currentYear, text: `A épousé ${partner.name} ${partner.familyName}.` });
        partner.memories.push({ year: currentYear, text: `A épousé ${c.name} ${c.familyName}.` });
        world.counters.totalMarriages++;
        recordGenealogy(world, c);
        recordGenealogy(world, partner);
      }
    }

    if (
      c.spouseId &&
      c.reproCooldown <= 0 &&
      currentPop + births < MAX_ACTIVE_CITIZENS &&
      rng() < 0.24
    ) {
      const spouse = byId.get(c.spouseId);
      if (spouse && spouse.alive) {
        const spot = findWalkableSpotNear(world, c.x, c.y, 1.8, rng) ?? { x: c.x, y: c.y };
        const child = createCitizen(world, spot.x, spot.y, rng, {
          age: 0,
          familyName: c.familyName,
          fatherId: c.appearance.gender === 'M' ? c.id : spouse.id,
          motherId: c.appearance.gender === 'F' ? c.id : spouse.id,
          generation: Math.max(c.generation, spouse.generation) + 1,
          villageId: c.villageId,
          civId: c.civId,
          profession: 'Enfant',
        });
        c.childIds.push(child.id);
        spouse.childIds.push(child.id);
        c.reproCooldown = randRange(7, 14, rng);
        spouse.reproCooldown = randRange(7, 14, rng);
        if (c.villageId) {
          const v = world.villages.find((vl) => vl.id === c.villageId);
          if (v) v.populationIds.push(child.id);
        }
        world.counters.totalBirths++;
        births++;
      }
    }
  }

  // 3. Villages economy, construction & expansion
  for (const v of world.villages) {
    v.populationIds = v.populationIds.filter((id) => {
      const cit = byId.get(id);
      return !!cit && cit.alive;
    });
    const pop = v.populationIds.length;
    if (pop === 0) continue;

    v.resources.food += Math.floor(pop * 2.2 + v.buildings.farms * 6);
    v.resources.wood += Math.floor(pop * 1.1 + 3);
    v.resources.stone += Math.floor(pop * 0.4 + 2);
    v.resources.gold += Math.floor(pop * 0.7 + v.buildings.workshops * 4);
    // Consumption
    v.resources.food = Math.max(0, v.resources.food - Math.floor(pop * 1.4));

    // Construct buildings autonomously
    if (v.resources.wood >= 30 && v.buildings.huts < Math.ceil(pop / 2) + 1) {
      v.resources.wood -= 25;
      v.buildings.huts++;
    } else if (v.resources.wood >= 35 && v.buildings.farms < Math.ceil(pop / 4)) {
      v.resources.wood -= 30;
      v.buildings.farms++;
    } else if (v.resources.stone >= 25 && v.buildings.workshops < Math.ceil(pop / 7)) {
      v.resources.stone -= 20;
      v.buildings.workshops++;
    } else if (v.resources.stone >= 45 && v.buildings.academy < 1 && pop >= 10) {
      v.resources.stone -= 40;
      v.buildings.academy++;
      addEvent(world, 'growth', `Académie érigée à ${v.name}`, `Les habitants de ${v.name} construisent leur première académie.`, 2, { villageId: v.id, civId: v.civId });
    } else if (v.resources.stone >= 70 && v.buildings.monument < 1 && pop >= 16) {
      v.resources.stone -= 65;
      v.buildings.monument++;
      addEvent(world, 'growth', `Grand monument à ${v.name}`, `Un monument historique célèbre l’essor de ${v.name}.`, 2, { villageId: v.id, civId: v.civId });
    }

    const prevTier = v.tier;
    updateVillageTier(v);
    if (v.tier !== prevTier) {
      paintTerritory(world, v);
      addEvent(
        world,
        'growth',
        `${v.name} devient une ${v.tier}`,
        `Avec ${pop} habitants, la communauté franchit un cap historique.`,
        2,
        { villageId: v.id, civId: v.civId }
      );
    }

    // Autonomous settler expedition for new villages
    if (pop >= 13 && world.villages.length < 18 && rng() < 0.08) {
      const candidate = findWalkableSpotNear(world, v.x, v.y, 14, rng);
      if (
        candidate &&
        world.villages.every((other) => Math.hypot(other.x - candidate.x, other.y - candidate.y) >= 8.5)
      ) {
        const pioneerId = v.populationIds.find((id) => {
          const c = byId.get(id);
          return c && c.alive && c.age >= 18 && !c.isLeader;
        });
        const pioneer = pioneerId ? byId.get(pioneerId) : undefined;
        if (pioneer) {
          v.populationIds = v.populationIds.filter((id) => id !== pioneer.id);
          pioneer.x = candidate.x;
          pioneer.y = candidate.y;
          foundVillageAt(world, candidate.x, candidate.y, pioneer, rng, v.civId);
          villagesFounded++;
        }
      }
    }
  }

  // Remove empty villages
  world.villages = world.villages.filter((v) => v.populationIds.length > 0);

  // 4. Civilizations: tech, politics, elections, economy, diplomacy
  for (const civ of world.civilizations) {
    const civVillages = world.villages.filter((v) => v.civId === civ.id);
    const civPop = world.citizens.filter((c) => c.alive && c.civId === civ.id).length;
    if (civVillages.length === 0 || civPop === 0) continue;

    if (!civ.capitalVillageId || !civVillages.some((v) => v.id === civ.capitalVillageId)) {
      civ.capitalVillageId = civVillages[0].id;
      civVillages[0].isCapital = true;
    }

    const academies = civVillages.reduce((acc, v) => acc + v.buildings.academy, 0);
    const goldIncome = civVillages.reduce((acc, v) => acc + Math.floor(v.populationIds.length * 0.6), 0);
    civ.economyGold += goldIncome;
    civ.techPoints += Math.max(1, Math.floor(civPop * 0.25 + academies * 3));
    civ.militaryPower = Math.floor(civPop * 1.4 + civ.unlockedTechs.length * 8);
    civ.inflationRate = Number(Math.max(0.4, Math.min(14, civ.inflationRate + (rng() - 0.48) * 0.4)).toFixed(1));
    civ.populationHistory.push(civPop);
    if (civ.populationHistory.length > 24) civ.populationHistory.shift();

    // Unlock technologies progressively
    for (const tech of TECH_TREE) {
      if (!civ.unlockedTechs.includes(tech.id) && civ.techPoints >= tech.cost) {
        civ.unlockedTechs.push(tech.id);
        const targetEra = ERA_ORDER[Math.min(ERA_ORDER.length - 1, tech.era)];
        if (ERA_ORDER.indexOf(targetEra) > ERA_ORDER.indexOf(civ.era)) {
          civ.era = targetEra;
        }
        addEvent(
          world,
          'tech',
          `Découverte : ${tech.name}`,
          `${civ.name} maîtrise ${tech.name.toLowerCase()} (${civ.era}).`,
          2,
          { civId: civ.id }
        );
        break;
      }
    }

    // Elections for republics / democracies / federations
    const isElectoral =
      civ.government === 'République' || civ.government === 'Démocratie' || civ.government === 'Fédération';
    if (isElectoral && currentYear - civ.lastElectionYear >= 10) {
      civ.lastElectionYear = currentYear;
      const candidates = world.citizens.filter((c) => c.alive && c.civId === civ.id && c.age >= 24);
      const winner = candidates.sort((a, b) => b.skills.leadership - a.skills.leadership)[0];
      if (winner) {
        civ.leaderId = winner.id;
        winner.isLeader = true;
        const party = pickOne(PARTY_NAMES, rng);
        const program = pickOne(ELECTION_PROGRAMS, rng);
        const voteShare = Math.floor(randRange(46, 68, rng));
        civ.electionHistory.push({
          year: currentYear,
          winnerName: `${winner.name} ${winner.familyName}`,
          party,
          program,
          voteShare,
        });
        if (civ.electionHistory.length > 10) civ.electionHistory.shift();
        addEvent(
          world,
          'election',
          `Élection : ${winner.name} ${winner.familyName}`,
          `Élu(e) à la tête de ${civ.name} avec ${voteShare}% des voix (${party}).`,
          2,
          { civId: civ.id, citizenId: winner.id }
        );
      }
    }
  }

  // Keep only active civilizations
  world.civilizations = world.civilizations.filter((civ) =>
    world.villages.some((v) => v.civId === civ.id)
  );

  // Prune dead citizens beyond a small memory budget to keep state lean
  if (world.citizens.length > MAX_ACTIVE_CITIZENS + 40) {
    world.citizens = world.citizens.filter((c) => c.alive);
  }

  // Maintain modest wildlife ecosystem
  const landTiles = world.tiles.filter((t) => isWalkableBiome(t.biome));
  if (world.animals.length < 16 && landTiles.length > 0 && rng() < 0.5) {
    const t = pickOne(landTiles, rng);
    createAnimal(world, t.x + 0.5, t.y + 0.5, rng() < 0.5 ? 'deer' : 'sheep', rng);
  }

  runCycleCheck(world, newMilestones);
  return { births, deaths, villagesFounded };
}

/**
 * Step simulation forward by dtSeconds * speedMultiplier.
 * Controlled citizen input moves the possessed citizen directly.
 */
export function stepWorldSimulation(
  world: WorldState,
  dtSeconds: number,
  speedMultiplier: number,
  controlInput?: { dx: number; dy: number; sprint?: boolean }
): { yearChanged: boolean; newMilestones: CycleMilestone[] } {
  const newMilestones: CycleMilestone[] = [];
  const clampedDt = Math.min(0.1, Math.max(0, dtSeconds));
  const simSpeed = Math.max(0, speedMultiplier);
  const rng = worldRng(world);

  // 1. World clock progression (1 real second at 1x = 0.08 years, so ~12.5s per year at 1x, ~0.6s at 20x)
  const yearsPerSecond = 0.08 * simSpeed;
  const prevYearInt = Math.floor(world.year);
  world.year += clampedDt * yearsPerSecond;

  const yearFrac = world.year - Math.floor(world.year);
  const seasonIdx = Math.min(3, Math.floor(yearFrac * 4));
  world.season = SEASONS[seasonIdx];
  world.seasonProgress = (yearFrac * 4) % 1;

  let yearChanged = false;
  const newYearInt = Math.floor(world.year);
  if (newYearInt > prevYearInt) {
    yearChanged = true;
    const yearsToTick = Math.min(3, newYearInt - prevYearInt);
    for (let i = 0; i < yearsToTick; i++) {
      advanceYearLogic(world, rng, newMilestones);
    }
  }

  // 2. Citizen autonomous movement & actions
  const movementDt = clampedDt * Math.min(4.5, Math.max(1, simSpeed * 0.45));
  for (const c of world.citizens) {
    if (!c.alive) continue;

    // Player direct control override
    if (c.controlledByPlayer) {
      c.action = 'controlled';
      if (controlInput && (controlInput.dx !== 0 || controlInput.dy !== 0)) {
        const len = Math.hypot(controlInput.dx, controlInput.dy) || 1;
        const speed = c.speed * (controlInput.sprint ? 2.4 : 1.7);
        const nx = c.x + (controlInput.dx / len) * speed * clampedDt * 2.2;
        const ny = c.y + (controlInput.dy / len) * speed * clampedDt * 2.2;
        const tile = getTileAt(world, nx, ny);
        if (tile && isLandBiome(tile.biome) && tile.biome !== 'volcano') {
          c.x = nx;
          c.y = ny;
          c.targetX = nx;
          c.targetY = ny;
        }
        c.facing = controlInput.dx < 0 ? 'left' : controlInput.dx > 0 ? 'right' : c.facing;
        c.action = controlInput.sprint ? 'run' : 'walk';
      } else {
        const dtx = c.targetX - c.x;
        const dty = c.targetY - c.y;
        const dist = Math.hypot(dtx, dty);
        if (dist > 0.15) {
          const step = Math.min(dist, c.speed * 1.9 * clampedDt * 2);
          const nx = c.x + (dtx / dist) * step;
          const ny = c.y + (dty / dist) * step;
          const tile = getTileAt(world, nx, ny);
          if (tile && isLandBiome(tile.biome)) {
            c.x = nx;
            c.y = ny;
            c.facing = dtx < 0 ? 'left' : 'right';
            c.action = 'walk';
          } else {
            c.targetX = c.x;
            c.targetY = c.y;
          }
        }
      }
      continue;
    }

    if (simSpeed === 0) continue;

    c.actionTimer -= clampedDt;
    const dx = c.targetX - c.x;
    const dy = c.targetY - c.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 0.12 && (c.action === 'walk' || c.action === 'run')) {
      const moveSpeed = c.speed * (c.action === 'run' ? 1.55 : 0.9);
      const step = Math.min(dist, moveSpeed * movementDt);
      const nx = c.x + (dx / dist) * step;
      const ny = c.y + (dy / dist) * step;
      const tile = getTileAt(world, nx, ny);
      if (tile && isWalkableBiome(tile.biome)) {
        c.x = nx;
        c.y = ny;
        c.facing = dx < -0.02 ? 'left' : dx > 0.02 ? 'right' : c.facing;
      } else {
        c.targetX = c.x;
        c.targetY = c.y;
        c.action = 'idle';
        c.actionTimer = 0.6;
      }
    } else if (c.actionTimer <= 0) {
      // Pick next autonomous action
      const roll = rng();
      if (c.energy < 28 || roll < 0.12) {
        c.action = 'rest';
        c.actionTimer = randRange(1.6, 3.0, rng);
        c.energy = Math.min(100, c.energy + 18);
      } else if (c.happiness > 86 && roll < 0.24) {
        c.action = 'celebrate';
        c.actionTimer = randRange(1.2, 2.2, rng);
      } else if (c.profession === 'Bâtisseur' && roll < 0.45) {
        c.action = 'build';
        c.actionTimer = randRange(1.5, 2.8, rng);
      } else if (roll < 0.56) {
        c.action = 'work';
        c.actionTimer = randRange(1.6, 3.0, rng);
        c.hunger = Math.max(15, c.hunger - 3);
        c.energy = Math.max(15, c.energy - 4);
      } else if (c.profession === 'Garde' && roll < 0.64) {
        c.action = 'fight';
        c.actionTimer = randRange(1.0, 1.8, rng);
      } else {
        const village = c.villageId ? world.villages.find((v) => v.id === c.villageId) : undefined;
        const anchorX = village ? village.x : c.x;
        const anchorY = village ? village.y : c.y;
        const nextSpot = findWalkableSpotNear(world, anchorX, anchorY, village ? village.radius + 1.8 : 4.5, rng);
        if (nextSpot) {
          c.targetX = nextSpot.x;
          c.targetY = nextSpot.y;
          c.action = rng() < 0.18 ? 'run' : 'walk';
          c.actionTimer = randRange(2.5, 5.5, rng);
        } else {
          c.action = 'idle';
          c.actionTimer = 1.0;
        }
      }
    }
  }

  // 3. Autonomous wildlife movement
  if (simSpeed > 0) {
    for (const a of world.animals) {
      a.moveTimer -= clampedDt;
      const dx = a.targetX - a.x;
      const dy = a.targetY - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.12) {
        const speed = a.species === 'wolf' ? 0.95 : 0.6;
        const step = Math.min(dist, speed * movementDt);
        const nx = a.x + (dx / dist) * step;
        const ny = a.y + (dy / dist) * step;
        const tile = getTileAt(world, nx, ny);
        if (tile && isWalkableBiome(tile.biome)) {
          a.x = nx;
          a.y = ny;
          a.facing = dx < -0.02 ? 'left' : dx > 0.02 ? 'right' : a.facing;
        } else {
          a.targetX = a.x;
          a.targetY = a.y;
        }
      } else if (a.moveTimer <= 0) {
        const spot = findWalkableSpotNear(world, a.x, a.y, 4.0, rng);
        if (spot) {
          a.targetX = spot.x;
          a.targetY = spot.y;
        }
        a.moveTimer = randRange(2.0, 5.5, rng);
      }
    }
  }

  return { yearChanged, newMilestones };
}

/**
 * Fast headless offline simulation used when a player returns after being away
 * (invoked either on the server via /api/simulate-offline or locally as fallback).
 */
export function simulateOfflineYears(
  world: WorldState,
  yearsToSimulate: number,
  realMinutesAway: number
): ReconnectionReport {
  const cappedYears = Math.max(0, Math.min(250, Math.floor(yearsToSimulate)));
  const previousYear = Math.floor(world.year);
  const startEventCount = world.events.length;
  const rng = worldRng(world, Math.floor(Date.now() % 100000));

  let totalBirths = 0;
  let totalDeaths = 0;
  let totalVillagesFounded = 0;
  const newMilestones: CycleMilestone[] = [];

  for (let i = 0; i < cappedYears; i++) {
    world.year += 1;
    const stats = advanceYearLogic(world, rng, newMilestones);
    totalBirths += stats.births;
    totalDeaths += stats.deaths;
    totalVillagesFounded += stats.villagesFounded;
  }

  world.updatedAtIso = new Date().toISOString();
  const highlights = world.events.slice(Math.max(0, startEventCount)).filter((e) => e.importance >= 2).slice(-8);

  return {
    worldName: world.name,
    realMinutesAway: Math.round(realMinutesAway),
    yearsSimulated: cappedYears,
    previousYear,
    newYear: Math.floor(world.year),
    births: totalBirths,
    deaths: totalDeaths,
    villagesFounded: totalVillagesFounded,
    newMilestones,
    highlights,
  };
}
