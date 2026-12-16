// Données de jeu : factions, unités, bâtiments, options.
// Tout est modifiable ici sans toucher au moteur.

export const FACTIONS = {
  nato: {
    id: 'nato', name: 'OTAN', color: 0x4f74a3, css: '#5b80b0', camo: 0x535d42,
    units: { inf: 'Fusilier', rocket: 'Javelin', tank: 'M1 Abrams', arty: 'M109 Paladin', heli: 'AH-64 Apache' },
    mods: { tank: { hp: 1.15 }, rocket: { range: 1.1 } },
  },
  russia: {
    id: 'russia', name: 'Russie', color: 0xa33a30, css: '#b4473c', camo: 0x56533a,
    units: { inf: 'Strelok', rocket: 'RPG-29', tank: 'T-90M', arty: '2S19 Msta', heli: 'Ka-52 Alligator' },
    mods: { tank: { dmg: 1.12, cost: 0.92 }, arty: { dmg: 1.15 } },
  },
  china: {
    id: 'china', name: 'Chine', color: 0xb8973a, css: '#c4a24a', camo: 0x4a5340,
    units: { inf: 'Fusilier APL', rocket: 'HJ-12', tank: 'Type 99A', arty: 'PLZ-05', heli: 'Z-10' },
    mods: { inf: { cost: 0.8, hp: 0.9 }, tank: { speed: 1.1 } },
  },
};

// armor: inf | veh | air | bld — multiplicateurs de l'arme contre chaque classe (0 = ne peut pas viser)
// sight : rayon de vision (brouillard de guerre)
export const UNITS = {
  inf: {
    kind: 'inf', armor: 'inf', hp: 60, speed: 4.6, range: 15, dmg: 9, cd: 0.8, cost: 100, time: 4,
    weapon: 'bullet', vs: { inf: 1, veh: 0.15, air: 0.3, bld: 0.25 }, radius: 0.6, sight: 32, from: 'barracks', key: 'Q',
  },
  rocket: {
    kind: 'rocket', armor: 'inf', hp: 55, speed: 4.2, range: 19, dmg: 45, cd: 2.6, cost: 200, time: 6,
    weapon: 'rocket', vs: { inf: 0.35, veh: 1, air: 0.9, bld: 0.7 }, radius: 0.6, sight: 34, from: 'barracks', key: 'W',
  },
  tank: {
    kind: 'tank', armor: 'veh', hp: 420, speed: 6.5, range: 21, dmg: 55, cd: 2.2, cost: 600, time: 11,
    weapon: 'shell', splash: 3, vs: { inf: 0.8, veh: 1, air: 0, bld: 1 }, radius: 2.2, sight: 36, from: 'factory', key: 'E',
  },
  arty: {
    kind: 'arty', armor: 'veh', hp: 170, speed: 4.6, range: 50, minRange: 10, dmg: 95, cd: 5.5, cost: 800, time: 14,
    weapon: 'artillery', splash: 6, vs: { inf: 1, veh: 0.8, air: 0, bld: 1.4 }, radius: 2.2, sight: 30, from: 'factory', key: 'R',
  },
  heli: {
    kind: 'heli', armor: 'air', hp: 260, speed: 13, range: 26, dmg: 38, cd: 1.5, cost: 1100, time: 15, alt: 15,
    weapon: 'rocket', vs: { inf: 0.8, veh: 1, air: 0.6, bld: 0.6 }, radius: 3, sight: 42, from: 'helipad', key: 'H',
  },
};

export const BUILDINGS = {
  hq:       { name: 'Quartier général', hp: 2000, w: 12, d: 12, h: 7, cost: 0,   time: 0,  income: 6, floors: 2, key: '' },
  barracks: { name: 'Caserne',          hp: 800,  w: 10, d: 8,  h: 5, cost: 400, time: 10, floors: 1, key: 'B', produces: ['inf', 'rocket'] },
  factory:  { name: 'Usine de blindés', hp: 1200, w: 14, d: 11, h: 7, cost: 800, time: 16, floors: 2, key: 'F', produces: ['tank', 'arty'], needs: 'barracks' },
  helipad:  { name: 'Héliport',         hp: 900,  w: 19, d: 14, h: 4, cost: 1000, time: 16, floors: 1, key: 'P', produces: ['heli'], needs: 'factory' },
  derrick:  { name: 'Derrick pétrolier', hp: 500, w: 6,  d: 6,  h: 4, cost: 500, time: 9,  income: 9, floors: 1, key: 'D', onOil: true },
  turret:   { name: 'Tourelle',         hp: 700,  w: 4,  d: 4,  h: 3, cost: 600, time: 9,  floors: 1, key: 'T',
              range: 28, dmg: 45, cd: 1.8, weapon: 'shell', splash: 2, vs: { inf: 0.9, veh: 1, air: 0.7, bld: 0.6 } },
};

export const BUILD_RADIUS = 34;      // distance max d'un bâtiment allié pour construire
export const START_MONEY = 2500;

export const MAP_SIZES = { small: 240, medium: 480, large: 800 };
export const VILLAGES = { small: 0, medium: 2, large: 6 };   // villages en plus de celui du centre
export const BUILDING_SIGHT = 38;

// Ambiance sombre : ciel couvert, lumière froide et rasante.
export const WEATHERS = {
  clear: { name: 'Été couvert',      sky: 0x6b7378, fog: 0x6b7378, fogDensity: 0.0032, sun: 1.15, sunColor: 0xdcd8cc, amb: 0.8, ground: 'summer' },
  rain:  { name: 'Pluie d\'automne', sky: 0x575d60, fog: 0x575d60, fogDensity: 0.0062, sun: 0.55, sunColor: 0xb8c0c8, amb: 0.85,  ground: 'autumn', precip: 'rain' },
  snow:  { name: 'Hiver, neige',     sky: 0x9a9fa3, fog: 0x9a9fa3, fogDensity: 0.0052, sun: 0.75, sunColor: 0xd0d8e0, amb: 0.95,  ground: 'winter', precip: 'snow' },
  fog:   { name: 'Brouillard',       sky: 0x7c7e79, fog: 0x7c7e79, fogDensity: 0.0125, sun: 0.45, sunColor: 0xc8c8c0, amb: 0.95,  ground: 'summer' },
  dusk:  { name: 'Crépuscule',       sky: 0x3d3835, fog: 0x3d3835, fogDensity: 0.0048, sun: 0.7,  sunColor: 0xc79466, amb: 0.65,  ground: 'autumn', sunLow: true },
};

export const PROPS = {
  house: { name: 'Maison', hp: 600, w: 8, d: 7, h: 6 },
  block: { name: 'Immeuble soviétique', hp: 1800, w: 20, d: 10, h: 14 },
  barn:  { name: 'Hangar de kolkhoze', hp: 700, w: 14, d: 8, h: 6 },
  church: { name: 'Église orthodoxe', hp: 1200, w: 10, d: 15, h: 9 },
  plant: { name: 'Usine désaffectée', hp: 2200, w: 24, d: 14, h: 9 },
};

export const DIFFICULTY = { easy: 0.7, normal: 1, hard: 1.45 };

export function unitStats(kind, faction) {
  const base = UNITS[kind];
  const m = FACTIONS[faction].mods[kind] || {};
  return {
    ...base,
    name: FACTIONS[faction].units[kind],
    hp: Math.round(base.hp * (m.hp || 1)),
    dmg: base.dmg * (m.dmg || 1),
    range: base.range * (m.range || 1),
    speed: base.speed * (m.speed || 1),
    cost: Math.round(base.cost * (m.cost || 1)),
  };
}
