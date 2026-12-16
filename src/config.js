// Données de jeu : factions, unités, bâtiments, options.
// Tout est modifiable ici sans toucher au moteur.

export const FACTIONS = {
  nato: {
    id: 'nato', name: 'OTAN', color: 0x3d7ad6, css: '#3d7ad6', camo: 0x5b6b45,
    units: { inf: 'Fusilier', rocket: 'Javelin', tank: 'M1 Abrams', arty: 'M109 Paladin' },
    mods: { tank: { hp: 1.15 }, rocket: { range: 1.1 } },
  },
  russia: {
    id: 'russia', name: 'Russie', color: 0xd23a2f, css: '#d23a2f', camo: 0x5e5a3c,
    units: { inf: 'Strelok', rocket: 'RPG-29', tank: 'T-90M', arty: '2S19 Msta' },
    mods: { tank: { dmg: 1.12, cost: 0.92 }, arty: { dmg: 1.15 } },
  },
  china: {
    id: 'china', name: 'Chine', color: 0xe8b923, css: '#e8b923', camo: 0x4f5d40,
    units: { inf: 'Fusilier APL', rocket: 'HJ-12', tank: 'Type 99A', arty: 'PLZ-05' },
    mods: { inf: { cost: 0.8, hp: 0.9 }, tank: { speed: 1.1 } },
  },
};

// armor: inf | veh | bld   — weapon multiplicateurs contre chaque classe
export const UNITS = {
  inf: {
    kind: 'inf', armor: 'inf', hp: 60, speed: 4.6, range: 15, dmg: 9, cd: 0.8, cost: 100, time: 4,
    weapon: 'bullet', vs: { inf: 1, veh: 0.15, bld: 0.25 }, radius: 0.6, from: 'barracks', key: 'Q',
  },
  rocket: {
    kind: 'rocket', armor: 'inf', hp: 55, speed: 4.2, range: 19, dmg: 45, cd: 2.6, cost: 200, time: 6,
    weapon: 'rocket', vs: { inf: 0.35, veh: 1, bld: 0.7 }, radius: 0.6, from: 'barracks', key: 'W',
  },
  tank: {
    kind: 'tank', armor: 'veh', hp: 420, speed: 6.5, range: 21, dmg: 55, cd: 2.2, cost: 600, time: 11,
    weapon: 'shell', splash: 3, vs: { inf: 0.8, veh: 1, bld: 1 }, radius: 2.2, from: 'factory', key: 'E',
  },
  arty: {
    kind: 'arty', armor: 'veh', hp: 170, speed: 4.6, range: 50, minRange: 10, dmg: 95, cd: 5.5, cost: 800, time: 14,
    weapon: 'artillery', splash: 6, vs: { inf: 1, veh: 0.8, bld: 1.4 }, radius: 2.2, from: 'factory', key: 'R',
  },
};

export const BUILDINGS = {
  hq:       { name: 'Quartier général', hp: 2000, w: 12, d: 12, h: 7, cost: 0,   time: 0,  income: 6, floors: 2, key: '' },
  barracks: { name: 'Caserne',          hp: 800,  w: 10, d: 8,  h: 5, cost: 400, time: 10, floors: 1, key: 'B', produces: ['inf', 'rocket'] },
  factory:  { name: 'Usine de blindés', hp: 1200, w: 14, d: 11, h: 7, cost: 800, time: 16, floors: 2, key: 'F', produces: ['tank', 'arty'], needs: 'barracks' },
  derrick:  { name: 'Derrick pétrolier', hp: 500, w: 6,  d: 6,  h: 4, cost: 500, time: 9,  income: 9, floors: 1, key: 'D', onOil: true },
  turret:   { name: 'Tourelle',         hp: 700,  w: 4,  d: 4,  h: 3, cost: 600, time: 9,  floors: 1, key: 'T',
              range: 26, dmg: 45, cd: 1.8, weapon: 'shell', splash: 2, vs: { inf: 0.9, veh: 1, bld: 0.6 } },
};

export const BUILD_RADIUS = 34;      // distance max d'un bâtiment allié pour construire
export const START_MONEY = 2500;

export const MAP_SIZES = { small: 180, medium: 240, large: 320 };

export const WEATHERS = {
  clear: { name: 'Été, ciel clair', sky: 0x9cc4e4, fog: 0x9cc4e4, fogDensity: 0.0022, sun: 1.6, amb: 0.75, ground: 'summer' },
  rain:  { name: 'Pluie d\'automne', sky: 0x7a8590, fog: 0x7a8590, fogDensity: 0.0055, sun: 0.7, amb: 0.8, ground: 'autumn', precip: 'rain' },
  snow:  { name: 'Hiver, neige',     sky: 0xc9d3dc, fog: 0xc9d3dc, fogDensity: 0.0045, sun: 1.0, amb: 0.95, ground: 'winter', precip: 'snow' },
  fog:   { name: 'Brouillard',       sky: 0xa9adab, fog: 0xa9adab, fogDensity: 0.012,  sun: 0.6, amb: 0.9, ground: 'summer' },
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
