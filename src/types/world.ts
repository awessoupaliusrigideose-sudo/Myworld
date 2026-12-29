export type BiomeType =
  | 'deep_ocean'
  | 'ocean'
  | 'coast'
  | 'plains'
  | 'forest'
  | 'desert'
  | 'mountain'
  | 'snow_peak'
  | 'river'
  | 'lake'
  | 'swamp'
  | 'volcano';

export type ClimateType = 'polar' | 'temperate' | 'arid' | 'tropical';

export type WorldArchetype = 'continents' | 'archipelago' | 'pangaea' | 'oceanic';

export type Season = 'Printemps' | 'Été' | 'Automne' | 'Hiver';

export type GovernmentType =
  | 'Tribale'
  | 'Monarchie'
  | 'République'
  | 'Démocratie'
  | 'Empire'
  | 'Dictature'
  | 'Fédération'
  | 'Gouvernement militaire';

export type SettlementTier = 'Campement' | 'Village' | 'Ville' | 'Cité-État' | 'Métropole';

export type EraStage =
  | 'Âge de la Pierre'
  | 'Âge du Bronze'
  | 'Âge du Fer'
  | 'Âge Médiéval'
  | 'Renaissance'
  | 'Ère Industrielle'
  | 'Ère Moderne'
  | 'Ère Spatiale';

export type Profession =
  | 'Cueilleur'
  | 'Fermier'
  | 'Bûcheron'
  | 'Mineur'
  | 'Bâtisseur'
  | 'Artisan'
  | 'Marchand'
  | 'Savant'
  | 'Garde'
  | 'Chef'
  | 'Aîné'
  | 'Enfant';

export type CitizenAction =
  | 'idle'
  | 'walk'
  | 'run'
  | 'work'
  | 'build'
  | 'rest'
  | 'celebrate'
  | 'fight'
  | 'controlled';

export type EmotionType =
  | 'Serein'
  | 'Joyeux'
  | 'Déterminé'
  | 'Curieux'
  | 'Inquiet'
  | 'Fatigué'
  | 'Fier'
  | 'En colère';

export type CreatorTool =
  | 'inspect'
  | 'control'
  | 'brush_ocean'
  | 'brush_plains'
  | 'brush_forest'
  | 'brush_desert'
  | 'brush_mountain'
  | 'brush_river'
  | 'brush_swamp'
  | 'brush_volcano'
  | 'spawn_citizen'
  | 'spawn_animal'
  | 'spawn_village';

export type AnimalSpecies = 'deer' | 'sheep' | 'wolf';

export interface TileData {
  x: number;
  y: number;
  biome: BiomeType;
  climate: ClimateType;
  elevation: number; // 0..1
  moisture: number; // 0..1
  fertility: number; // 0..1
  variant: number; // 0..3 deterministic visual variation
  ownerCivId: string | null;
  villageId: string | null;
  resourceWood: number;
  resourceFood: number;
  resourceStone: number;
}

export interface CitizenAppearance {
  skinTone: string;
  hairColor: string;
  tunicColor: string;
  cloakColor: string;
  gender: 'F' | 'M';
  style: number; // 0..2
}

export interface CitizenSkills {
  gathering: number;
  building: number;
  farming: number;
  craft: number;
  combat: number;
  knowledge: number;
  leadership: number;
}

export interface CitizenMemory {
  year: number;
  text: string;
}

export interface Citizen {
  id: string;
  name: string;
  familyName: string;
  age: number;
  lifeExpectancy: number;
  alive: boolean;
  x: number; // tile-space float
  y: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  speed: number;
  facing: 'left' | 'right';
  action: CitizenAction;
  actionTimer: number;
  health: number; // 0..100
  energy: number; // 0..100
  hunger: number; // 0..100 (100 = full)
  happiness: number; // 0..100
  profession: Profession;
  personality: string[];
  ambition: string;
  emotion: EmotionType;
  opinion: string;
  appearance: CitizenAppearance;
  skills: CitizenSkills;
  villageId: string | null;
  civId: string | null;
  spouseId: string | null;
  fatherId: string | null;
  motherId: string | null;
  childIds: string[];
  friendIds: string[];
  birthYear: number;
  deathYear: number | null;
  generation: number;
  memories: CitizenMemory[];
  personalHistory: string[];
  isLeader: boolean;
  controlledByPlayer: boolean;
  reproCooldown: number;
}

export interface Animal {
  id: string;
  species: AnimalSpecies;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facing: 'left' | 'right';
  health: number;
  moveTimer: number;
}

export interface VillageBuildings {
  huts: number;
  farms: number;
  workshops: number;
  granaries: number;
  walls: number;
  academy: number;
  monument: number;
}

export interface VillageResources {
  food: number;
  wood: number;
  stone: number;
  gold: number;
}

export interface Village {
  id: string;
  name: string;
  civId: string;
  founderId: string;
  leaderId: string | null;
  x: number;
  y: number;
  radius: number;
  tier: SettlementTier;
  foundedYear: number;
  populationIds: string[];
  resources: VillageResources;
  buildings: VillageBuildings;
  isCapital: boolean;
  culture: string;
  morale: number;
  defense: number;
}

export interface ElectionRecord {
  year: number;
  winnerName: string;
  party: string;
  program: string;
  voteShare: number;
}

export interface Civilization {
  id: string;
  name: string;
  color: string;
  bannerSymbol: string;
  motto: string;
  foundedYear: number;
  capitalVillageId: string | null;
  leaderId: string | null;
  government: GovernmentType;
  era: EraStage;
  techPoints: number;
  unlockedTechs: string[];
  languageName: string;
  religionName: string;
  cultureTrait: string;
  economyGold: number;
  inflationRate: number;
  taxRate: number;
  publicDebt: number;
  militaryPower: number;
  warWithCivIds: string[];
  alliedCivIds: string[];
  lastElectionYear: number;
  electionHistory: ElectionRecord[];
  populationHistory: number[];
}

export interface WorldEvent {
  id: string;
  year: number;
  season: Season;
  type:
    | 'foundation'
    | 'birth'
    | 'death'
    | 'marriage'
    | 'growth'
    | 'tech'
    | 'politics'
    | 'election'
    | 'economy'
    | 'war'
    | 'peace'
    | 'cycle'
    | 'disaster'
    | 'creator';
  title: string;
  description: string;
  civId?: string;
  villageId?: string;
  citizenId?: string;
  importance: 1 | 2 | 3; // 3 = major historical event
}

export interface CycleMilestone {
  id: string;
  year: number;
  interval: 50 | 200 | 500 | 1000;
  title: string;
  summary: string;
  dominantCivName: string;
  totalPopulation: number;
  totalVillages: number;
  majorShift: string;
}

export interface GenealogyNode {
  id: string;
  name: string;
  familyName: string;
  generation: number;
  birthYear: number;
  deathYear: number | null;
  fatherId: string | null;
  motherId: string | null;
  spouseId: string | null;
  profession: Profession;
  civId: string | null;
  isLeader: boolean;
  alive: boolean;
}

export interface WorldCounters {
  citizenSeq: number;
  villageSeq: number;
  civSeq: number;
  animalSeq: number;
  eventSeq: number;
  milestoneSeq: number;
  totalBirths: number;
  totalDeaths: number;
  totalMarriages: number;
  totalWars: number;
  lastCycle50: number;
  lastCycle200: number;
  lastCycle500: number;
  lastCycle1000: number;
}

export interface WorldConfig {
  name: string;
  seed: number;
  archetype: WorldArchetype;
  width: number;
  height: number;
  initialPopulation: number;
  climateBalance: 'balanced' | 'warm' | 'cold' | 'lush';
  volcanoCount: number;
}

export interface WorldState {
  id: string;
  name: string;
  seed: number;
  archetype: WorldArchetype;
  width: number;
  height: number;
  year: number;
  season: Season;
  seasonProgress: number; // 0..1 within current season
  tiles: TileData[]; // length = width * height, index = y * width + x
  citizens: Citizen[];
  animals: Animal[];
  villages: Village[];
  civilizations: Civilization[];
  events: WorldEvent[];
  milestones: CycleMilestone[];
  genealogy: GenealogyNode[];
  counters: WorldCounters;
  createdAtIso: string;
  updatedAtIso: string;
  ownerId?: string;
}

export interface WorldSummary {
  id: string;
  name: string;
  seed: number;
  archetype: WorldArchetype;
  width: number;
  height: number;
  year: number;
  season: Season;
  population: number;
  villageCount: number;
  civCount: number;
  source: 'cloud' | 'local';
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ReconnectionReport {
  worldName: string;
  realMinutesAway: number;
  yearsSimulated: number;
  previousYear: number;
  newYear: number;
  births: number;
  deaths: number;
  villagesFounded: number;
  newMilestones: CycleMilestone[];
  highlights: WorldEvent[];
  narrativeSummary?: string;
}

export interface SelectionTarget {
  kind: 'citizen' | 'village' | 'civ' | 'tile';
  id?: string;
  x?: number;
  y?: number;
}

export interface GameSettings {
  showBorders: boolean;
  showLabels: boolean;
  showClouds: boolean;
  showGrid: boolean;
  sfxEnabled: boolean;
  sfxVolume: number; // 0..1
  autoSave: boolean;
}
