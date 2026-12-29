import { pickOne } from './rng.ts';

const FIRST_NAMES_F = [
  'Alya', 'Maïa', 'Sora', 'Néry', 'Lina', 'Élia', 'Kaya', 'Tala', 'Ophé', 'Zara',
  'Mina', 'Yuna', 'Irène', 'Sélène', 'Véra', 'Cora', 'Dina', 'Naël', 'Alba', 'Rhea',
  'Lyra', 'Théa', 'Esmé', 'Féa', 'Héna', 'Ilda', 'Jana', 'Mélia', 'Nora', 'Orla',
];

const FIRST_NAMES_M = [
  'Arno', 'Taro', 'Kael', 'Milo', 'Orin', 'Soren', 'Évan', 'Dario', 'Nolan', 'Yanis',
  'Léo', 'Ronan', 'Théo', 'Benoît', 'Célian', 'Elias', 'Galo', 'Hugo', 'Idris', 'Jules',
  'Kieran', 'Malik', 'Néo', 'Oren', 'Perrin', 'Sami', 'Tobias', 'Valen', 'Zénon', 'Aël',
];

const FAMILY_NAMES = [
  'Varen', 'Solis', 'Kestrel', 'Delval', 'Oria', 'Marn', 'Talis', 'Belmont', 'Verin', 'Corvus',
  'Lorin', 'Alvar', 'Névé', 'Bréval', 'Sable', 'Oréa', 'Dunan', 'Farel', 'Garon', 'Halvor',
  'Isora', 'Jardin', 'Kova', 'Lumen', 'Morel', 'Nadir', 'Opal', 'Péran', 'Quen', 'Rivel',
];

const VILLAGE_PREFIX = [
  'Val', 'Mont', 'Port', 'Bois', 'Rive', 'Haute', 'Roche', 'Clair', 'Belle', 'Oren',
  'Sol', 'Aube', 'Vieux', 'Tour', 'Font', 'Sable', 'Brume', 'Crête', 'Névé', 'Lune',
];

const VILLAGE_SUFFIX = [
  'or', 'bourg', 'val', 'mont', 'cairn', 'garde', 'lac', 'rive', 'terre', 'fort',
  'champs', 'dore', 'vire', 'mare', 'nord', 'sud', 'aube', 'pré', 'pont', 'ciel',
];

const CIV_NAMES = [
  'Confédération d’Oria', 'Royaume de Valdor', 'Ligue de Solis', 'Empire de Kestrel',
  'République des Brumes', 'Cité-Alliance de Marn', 'Dominion de Névé', 'Union de Talis',
  'Principauté d’Aube', 'Archipel d’Alvar', 'Couronne de Varen', 'Fédération d’Isora',
];

const CIV_COLORS = [
  '#e09f3e', '#58a4b0', '#d16666', '#6da34d', '#a67db8', '#d97a4a', '#5d85c4', '#c9b458',
];

const BANNERS = ['☉', '◈', '▲', '✦', '❖', '⬡', '✧', '⊕'];

const MOTTOS = [
  'Par la terre et la mémoire',
  'Ce que nous bâtissons perdure',
  'Un horizon commun pour tous',
  'Sagesse dans l’effort, force dans la paix',
  'Des racines profondes vers les étoiles',
  'Toujours bâtir au-delà de la crête',
];

const LANGUAGES = [
  'Orienne', 'Valdique', 'Solienne', 'Késtrale', 'Brumien', 'Marnique', 'Talisien', 'Névéen',
];

const RELIGIONS = [
  'Culte de l’Aube', 'Voie des Anciens', 'Cercle des Eaux', 'Foi du Foyer',
  'Astrologie du Zénith', 'Humanisme Libre', 'Harmonie des Quatre Vents', 'Savoir Universel',
];

const CULTURE_TRAITS = [
  'Bâtisseurs', 'Navigateurs', 'Érudits', 'Artisans', 'Agronomes', 'Diplomates', 'Explorateurs', 'Stratèges',
];

export const PERSONALITY_TRAITS = [
  'Curieux', 'Prudent', 'Ambitieux', 'Généreux', 'Tenace', 'Pacifique',
  'Inventif', 'Sociable', 'Réfléchi', 'Audacieux', 'Patient', 'Loyal',
];

export const AMBITIONS = [
  'Fonder une grande lignée',
  'Bâtir un monument durable',
  'Découvrir de nouvelles terres',
  'Devenir dirigeant de la communauté',
  'Maîtriser les savoirs anciens',
  'Assurer l’abondance du village',
  'Préserver la paix entre les peuples',
  'Ouvrir la route vers les étoiles',
];

export const OPINIONS = [
  'Favorable aux échanges commerciaux',
  'Prône la prudence face aux voisins',
  'Souhaite davantage d’écoles et d’archives',
  'Défend les traditions des fondateurs',
  'Appelle à de nouvelles réformes politiques',
  'Soutient l’expansion agricole',
  'Espère une alliance continentale',
  'Valorise la liberté individuelle',
];

export const SKIN_TONES = ['#f2d2b6', '#e6b891', '#d49a6a', '#b5764c', '#8d5524', '#633b1d'];
export const HAIR_COLORS = ['#1d1815', '#3b2820', '#5c3c24', '#8f6237', '#b98b4c', '#7a3424', '#4e555c'];
export const TUNIC_COLORS = ['#c47d3b', '#4d7a99', '#5f8a5e', '#995353', '#7f6696', '#b3954d', '#5c6e78', '#8a5c44'];
export const CLOAK_COLORS = ['#3b4956', '#5e4032', '#354f3d', '#4d364d', '#6e522d', '#4a3535'];

export const TECH_TREE: { id: string; name: string; cost: number; era: number }[] = [
  { id: 'fire', name: 'Maîtrise du feu', cost: 20, era: 0 },
  { id: 'agriculture', name: 'Agriculture organisée', cost: 45, era: 0 },
  { id: 'bronze', name: 'Métallurgie du bronze', cost: 90, era: 1 },
  { id: 'writing', name: 'Écriture & archives', cost: 140, era: 1 },
  { id: 'iron', name: 'Travail du fer', cost: 210, era: 2 },
  { id: 'medicine', name: 'Médecine antique', cost: 280, era: 2 },
  { id: 'engineering', name: 'Ingénierie & murailles', cost: 380, era: 3 },
  { id: 'printing', name: 'Imprimerie & savoirs', cost: 500, era: 4 },
  { id: 'energy', name: 'Énergie & machines', cost: 660, era: 5 },
  { id: 'telecom', name: 'Communications globales', cost: 850, era: 6 },
  { id: 'computing', name: 'Informatique & robotique', cost: 1100, era: 6 },
  { id: 'biotech', name: 'Biotechnologies avancées', cost: 1400, era: 7 },
  { id: 'spaceflight', name: 'Exploration spatiale', cost: 1800, era: 7 },
];

export const PARTY_NAMES = [
  'Parti du Progrès',
  'Cercle des Bâtisseurs',
  'Alliance Traditionnelle',
  'Ligue Civique',
  'Front de l’Avenir',
];

export const ELECTION_PROGRAMS = [
  'Investir dans les greniers et la santé publique',
  'Renforcer les défenses et l’armée citoyenne',
  'Financer les académies et la recherche scientifique',
  'Développer les échanges commerciaux et les routes',
  'Réduire les impôts et soutenir les familles',
];

export function generateCitizenName(gender: 'F' | 'M', rng: () => number): string {
  return gender === 'F' ? pickOne(FIRST_NAMES_F, rng) : pickOne(FIRST_NAMES_M, rng);
}

export function generateFamilyName(rng: () => number): string {
  return pickOne(FAMILY_NAMES, rng);
}

export function generateVillageName(seq: number, rng: () => number): string {
  const base = `${pickOne(VILLAGE_PREFIX, rng)}${pickOne(VILLAGE_SUFFIX, rng)}`;
  return seq > 18 ? `${base} ${seq}` : base;
}

export function generateCivProfile(seq: number, rng: () => number) {
  const idx = (seq - 1) % CIV_NAMES.length;
  const color = CIV_COLORS[(seq - 1) % CIV_COLORS.length];
  const baseName = CIV_NAMES[idx];
  return {
    name: seq > CIV_NAMES.length ? `${baseName} ${Math.ceil(seq / CIV_NAMES.length)}` : baseName,
    color,
    bannerSymbol: BANNERS[(seq - 1) % BANNERS.length],
    motto: pickOne(MOTTOS, rng),
    languageName: pickOne(LANGUAGES, rng),
    religionName: pickOne(RELIGIONS, rng),
    cultureTrait: pickOne(CULTURE_TRAITS, rng),
  };
}
