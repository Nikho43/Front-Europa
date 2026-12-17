// Données de jeu : factions, unités, bâtiments, énergie, roue technologique.
// Tout est modifiable ici sans toucher au moteur.

export const FACTIONS = {
  nato: {
    id: 'nato', idx: 0, name: 'OTAN', color: 0x4f74a3, css: '#5b80b0', camo: 0x535d42,
    bonus: 'Blindés robustes, missiles et aviation de pointe',
    mods: { tank: { hp: 1.15 }, heavy: { hp: 1.12 }, rocket: { range: 1.1 }, fighter: { dmg: 1.15 }, sam: { range: 1.1 } },
  },
  russia: {
    id: 'russia', idx: 1, name: 'Russie', color: 0xa33a30, css: '#b4473c', camo: 0x56533a,
    bonus: 'Chars puissants et moins chers, artillerie et missiles lourds',
    mods: { tank: { dmg: 1.12, cost: 0.92 }, heavy: { dmg: 1.1 }, arty: { dmg: 1.15 }, mlrs: { dmg: 1.15 }, ballistic: { cost: 0.85 }, ew: { cost: 0.8 } },
  },
  china: {
    id: 'china', idx: 2, name: 'Chine', color: 0xb8973a, css: '#c4a24a', camo: 0x4a5340,
    bonus: 'Infanterie nombreuse, chars rapides, drones bon marché',
    mods: { inf: { cost: 0.8, hp: 0.9 }, tank: { speed: 1.1 }, uav: { cost: 0.75 }, loiter: { cost: 0.75 }, fpv: { cost: 0.75 }, usv: { cost: 0.8 } },
  },
};
// couleurs de joueurs quand plusieurs camps ont la même faction
export const PLAYER_COLORS = [['#5b80b0', 0x4f74a3], ['#b4473c', 0xa33a30], ['#c4a24a', 0xb8973a], ['#5f9a5a', 0x4f8a4a], ['#8f6bb5', 0x7a58a0], ['#c47a3a', 0xb06a2a], ['#4fa0a8', 0x3f9098], ['#b0b0a8', 0x9a9a92]];

// Multiplicateurs de dégâts de chaque arme contre chaque classe de blindage (0 = ne peut pas viser).
export const VS = {
  bullet:     { inf: 1,    veh: 0.12, air: 0.25, naval: 0.08, sub: 0,   bld: 0.2 },
  mg:         { inf: 1.3,  veh: 0.15, air: 0.35, naval: 0.1,  sub: 0,   bld: 0.2 },
  sniper:     { inf: 3,    veh: 0.05, air: 0,    naval: 0,    sub: 0,   bld: 0.05 },
  rocket:     { inf: 0.35, veh: 1,    air: 0.5,  naval: 0.7,  sub: 0,   bld: 0.7 },
  missile:    { inf: 0.4,  veh: 1.25, air: 0,    naval: 0.9,  sub: 0,   bld: 0.8 },
  aamissile:  { inf: 0,    veh: 0,    air: 1.5,  naval: 0,    sub: 0,   bld: 0 },
  autocannon: { inf: 1,    veh: 0.45, air: 1,    naval: 0.4,  sub: 0,   bld: 0.35 },
  shell:      { inf: 0.6,  veh: 1.4,  air: 0,    naval: 0.9,  sub: 0,   bld: 1 },
  artillery:  { inf: 1,    veh: 0.8,  air: 0,    naval: 0.6,  sub: 0,   bld: 1.4 },
  mlrs:       { inf: 1,    veh: 0.7,  air: 0,    naval: 0.6,  sub: 0,   bld: 1.2 },
  ballistic:  { inf: 1,    veh: 1,    air: 0,    naval: 0.8,  sub: 0,   bld: 1.6 },
  cruise:     { inf: 0.8,  veh: 1,    air: 0,    naval: 1.3,  sub: 0,   bld: 1.3 },
  bomb:       { inf: 1,    veh: 1,    air: 0,    naval: 1,    sub: 0,   bld: 1.5 },
  torpedo:    { inf: 0,    veh: 0,    air: 0,    naval: 1.3,  sub: 1.3, bld: 0 },
  fpv:        { inf: 0.8,  veh: 1.4,  air: 0,    naval: 0.6,  sub: 0,   bld: 0.4 },
  kamikaze:   { inf: 1,    veh: 1.3,  air: 0,    naval: 1.1,  sub: 0,   bld: 1.1 },
  none:       { inf: 0,    veh: 0,    air: 0,    naval: 0,    sub: 0,   bld: 0 },
};

export const CATS = { inf: 'Infanterie', veh: 'Véhicules', air: 'Aérien', naval: 'Naval' };

// names : [OTAN, Russie, Chine]
// model : soldier | tracked | wheeled | heli | jet | drone | ship | sub
// top   : silhouette de la partie supérieure du véhicule ou du navire
const I = (o) => ({ cat: 'inf', armor: 'inf', model: 'soldier', from: 'barracks', radius: 0.6, sight: 32, ...o });
const V = (o) => ({ cat: 'veh', armor: 'veh', from: 'factory', radius: 2.2, sight: 36, ...o });
const A = (o) => ({ cat: 'air', armor: 'air', from: 'helipad', radius: 3, sight: 46, ...o });
const N = (o) => ({ cat: 'naval', armor: 'naval', model: 'ship', from: 'shipyard', radius: 4, sight: 48, naval: true, ...o });

export const UNITS = {
  // ---------- Infanterie ----------
  inf:      I({ names: ['Fusilier', 'Strelok', 'Fusilier APL'], hp: 60, speed: 4.6, range: 15, dmg: 9, cd: 0.8, cost: 100, time: 4, weapon: 'bullet', desc: 'Fantassin polyvalent' }),
  rocket:   I({ names: ['Javelin', 'RPG-29', 'HJ-12'], hp: 55, speed: 4.2, range: 19, dmg: 45, cd: 2.6, cost: 200, time: 6, weapon: 'rocket', gear: 'tube', desc: 'Antichar' }),
  manpads:  I({ names: ['Stinger', 'Igla-S', 'QW-2'], hp: 55, speed: 4.2, range: 28, dmg: 60, cd: 3, cost: 250, time: 6, weapon: 'aamissile', gear: 'manpads', desc: 'Antiaérien portable' }),
  mg:       I({ names: ['Mitrailleur M240', 'Mitrailleur PKM', 'Mitrailleur QJY-88'], hp: 75, speed: 3.9, range: 17, dmg: 6, cd: 0.22, cost: 180, time: 5, weapon: 'mg', gear: 'mg', desc: 'Fauche l\'infanterie' }),
  medic:    I({ names: ['Infirmier', 'Sanitar', 'Infirmier APL'], hp: 60, speed: 4.8, range: 0, dmg: 0, cd: 1, cost: 150, time: 5, weapon: 'none', heal: 9, gear: 'medic', desc: 'Soigne et relève les blessés' }),
  engineer: I({ names: ['Sapeur du génie', 'Sapeur', 'Sapeur APL'], hp: 60, speed: 4.4, range: 0, dmg: 0, cd: 1, cost: 300, time: 7, weapon: 'none', engineer: true, gear: 'engineer', desc: 'Répare et capture les bâtiments' }),
  sniper:   I({ names: ['Tireur M2010', 'Tireur SVD', 'Tireur QBU-88'], hp: 45, speed: 4.2, range: 36, dmg: 60, cd: 3.4, cost: 350, time: 8, weapon: 'sniper', gear: 'sniper', stealth: true, sight: 44, needs: 'intel', desc: 'Furtif, élimine l\'infanterie de loin' }),
  sf:       I({ names: ['Delta Force', 'Spetsnaz', 'Épées acérées'], hp: 110, speed: 5.2, range: 18, dmg: 14, cd: 0.55, cost: 500, time: 10, weapon: 'bullet', c4: true, gear: 'sf', needs: 'intel', desc: 'Pose du C4 sur les bâtiments' }),
  spy:      I({ names: ['Agent CIA', 'Agent GRU', 'Agent MSS'], hp: 40, speed: 5, range: 0, dmg: 0, cd: 1, cost: 600, time: 10, weapon: 'none', spy: true, stealth: true, gear: 'spy', needs: 'intel', desc: 'Infiltre : vol, sabotage, renseignement' }),
  fpv:      I({ names: ['Opérateur FPV', 'Opérateur FPV', 'Opérateur FPV'], hp: 50, speed: 4.3, range: 42, minRange: 6, dmg: 85, cd: 7, cost: 350, time: 7, weapon: 'fpv', gear: 'fpv', needs: 'research', desc: 'Drones kamikazes contre les blindés' }),

  // ---------- Véhicules ----------
  recon:    V({ names: ['Fennek', 'BRDM-2', 'Type 08 Recon'], model: 'wheeled', top: 'mg', hp: 180, speed: 11, range: 18, dmg: 7, cd: 0.3, cost: 300, time: 6, weapon: 'mg', sight: 58, detect: 22, radius: 1.8, desc: 'Éclaireur rapide, grande vision' }),
  apc:      V({ names: ['Stryker', 'BTR-82A', 'ZBL-08'], model: 'wheeled', top: 'apc', hp: 300, speed: 9.5, range: 16, dmg: 7, cd: 0.3, cost: 450, time: 8, weapon: 'mg', transport: 6, desc: 'Transporte 6 fantassins' }),
  ifv:      V({ names: ['M2 Bradley', 'BMP-3', 'ZBD-04A'], model: 'tracked', top: 'ifv', hp: 380, speed: 7.5, range: 21, dmg: 13, cd: 0.45, cost: 650, time: 10, weapon: 'autocannon', transport: 4, desc: 'Canon automatique, transporte 4 fantassins' }),
  tank:     V({ names: ['M1A2 Abrams', 'T-90M', 'Type 99A'], model: 'tracked', top: 'tank', hp: 420, speed: 6.5, range: 21, dmg: 55, cd: 2.2, cost: 600, time: 11, weapon: 'shell', splash: 3, desc: 'Char de combat principal' }),
  heavy:    V({ names: ['Leopard 2A7', 'T-14 Armata', 'VT-4'], model: 'tracked', top: 'heavy', hp: 680, speed: 5.2, range: 24, dmg: 82, cd: 2.8, cost: 1000, time: 15, weapon: 'shell', splash: 3.5, radius: 2.5, needs: 'research', desc: 'Char lourd de dernière génération' }),
  td:       V({ names: ['M1134 ATGM', 'Khrizantema-S', 'AFT-10'], model: 'tracked', top: 'td', hp: 260, speed: 7, range: 34, dmg: 95, cd: 4, cost: 800, time: 11, weapon: 'missile', desc: 'Chasseur de chars, missiles longue portée' }),
  caesar:   V({ names: ['CAESAR', '2S43 Malva', 'PCL-181'], model: 'wheeled', top: 'gun', hp: 180, speed: 8.5, range: 60, minRange: 12, dmg: 90, cd: 5, cost: 850, time: 12, weapon: 'artillery', splash: 6, desc: 'Canon automoteur sur camion, rapide' }),
  arty:     V({ names: ['M109 Paladin', '2S19 Msta', 'PLZ-05'], model: 'tracked', top: 'arty', hp: 210, speed: 4.6, range: 52, minRange: 10, dmg: 100, cd: 5.5, cost: 800, time: 14, weapon: 'artillery', splash: 6, desc: 'Obusier chenillé' }),
  mlrs:     V({ names: ['M142 HIMARS', 'BM-30 Smerch', 'PHL-16'], model: 'wheeled', top: 'mlrs', hp: 200, speed: 7, range: 72, minRange: 18, dmg: 55, cd: 16, salvo: 6, cost: 1300, time: 16, weapon: 'mlrs', splash: 5, needs: 'research', desc: 'Lance-roquettes multiple, salves dévastatrices' }),
  ballistic:V({ names: ['ATACMS', '9K720 Iskander', 'DF-15'], model: 'wheeled', top: 'ballistic', hp: 220, speed: 6, range: 150, minRange: 30, dmg: 420, cd: 45, cost: 2200, time: 22, weapon: 'ballistic', splash: 11, radius: 2.5, needs: 'research', desc: 'Missile balistique tactique' }),
  spaa:     V({ names: ['Gepard', 'Pantsir-S1', 'PGZ-09'], model: 'tracked', top: 'spaa', hp: 260, speed: 6.5, range: 30, dmg: 16, cd: 0.28, cost: 700, time: 10, weapon: 'autocannon', vs: { inf: 0.6, veh: 0.2, air: 1.3, naval: 0.2, sub: 0, bld: 0.1 }, detect: 0, desc: 'Canons antiaériens' }),
  sam:      V({ names: ['Patriot', 'S-400', 'HQ-9'], model: 'wheeled', top: 'sam', hp: 200, speed: 5, range: 64, dmg: 130, cd: 5, cost: 1400, time: 16, weapon: 'aamissile', needs: 'research', desc: 'Défense antiaérienne à longue portée' }),
  ew:       V({ names: ['AN/MLQ-40', 'Krasukha-4', 'DJ-2 GE'], model: 'wheeled', top: 'ew', hp: 200, speed: 6, range: 0, dmg: 0, cd: 1, cost: 900, time: 12, weapon: 'none', jam: 36, detect: 36, needs: 'intel', desc: 'Brouille drones et missiles, détecte les furtifs' }),
  engtruck: V({ names: ['Camion du génie', 'IMR-3M', 'GCZ-111'], model: 'wheeled', top: 'crane', hp: 300, speed: 7, range: 0, dmg: 0, cd: 1, cost: 600, time: 10, weapon: 'none', buildAnchor: 30, desc: 'Permet de construire autour de lui' }),
  supply:   V({ names: ['HEMTT ravitailleur', 'KamAZ ravitailleur', 'Shaanxi ravitailleur'], model: 'wheeled', top: 'cargo', hp: 220, speed: 8, range: 0, dmg: 0, cd: 1, cost: 400, time: 7, weapon: 'none', resupply: 16, desc: 'Ravitaille en carburant et en munitions (+35 % de cadence) autour de lui' }),
  wrecker:  V({ names: ['M88 Hercules', 'BREM-1', 'Type 654'], model: 'tracked', top: 'crane', hp: 380, speed: 6.5, range: 0, dmg: 0, cd: 1, cost: 500, time: 9, weapon: 'none', repairVeh: 14, desc: 'Répare les véhicules proches' }),

  // ---------- Aérien ----------
  heli:     A({ names: ['AH-64 Apache', 'Ka-52 Alligator', 'Z-10'], model: 'heli', hp: 260, speed: 13, range: 26, dmg: 38, cd: 1.5, cost: 1100, time: 15, alt: 15, weapon: 'rocket', vs: { inf: 0.8, veh: 1, air: 0.6, naval: 0.8, sub: 0, bld: 0.6 }, desc: 'Hélicoptère d\'attaque' }),
  transheli:A({ names: ['CH-47 Chinook', 'Mi-8AMTSh', 'Z-20'], model: 'heli', heavy: true, hp: 320, speed: 14, range: 0, dmg: 0, cd: 1, cost: 700, time: 12, alt: 14, weapon: 'none', transport: 8, desc: 'Transporte 8 fantassins' }),
  uav:      A({ names: ['MQ-9 Reaper', 'Orion', 'Wing Loong II'], model: 'drone', hp: 120, speed: 11, range: 32, dmg: 60, cd: 7, cost: 700, time: 10, alt: 26, weapon: 'missile', drone: true, sight: 72, detect: 28, radius: 2.5, needs: 'research', desc: 'Drone de reconnaissance armé' }),
  loiter:   A({ names: ['Switchblade 600', 'Lancet-3', 'CH-901'], model: 'loiter', hp: 40, speed: 17, range: 3, dmg: 260, cd: 1, cost: 300, time: 6, alt: 12, weapon: 'kamikaze', drone: true, kamikaze: true, radius: 1.2, desc: 'Munition rôdeuse kamikaze' }),
  fighter:  A({ names: ['F-35A', 'Su-57', 'J-20'], model: 'jet', from: 'airbase', plane: true, hp: 300, speed: 34, range: 44, dmg: 95, cd: 2, ammo: 4, cost: 1600, time: 18, alt: 34, weapon: 'aamissile', radius: 3.5, sight: 60, desc: 'Chasseur : supériorité aérienne' }),
  strike:   A({ names: ['F-15E Strike Eagle', 'Su-34', 'JH-7A'], model: 'jet', top: 'strike', from: 'airbase', plane: true, hp: 360, speed: 28, range: 9, dmg: 320, cd: 1.5, ammo: 2, splash: 9, cost: 1800, time: 20, alt: 30, weapon: 'bomb', radius: 3.8, sight: 56, needs: 'research', desc: 'Bombardier tactique' }),
  cas:      A({ names: ['A-10C Thunderbolt', 'Su-25SM3', 'Q-5'], model: 'jet', top: 'cas', from: 'airbase', plane: true, hp: 460, speed: 22, range: 28, dmg: 22, cd: 0.12, ammo: 40, cost: 1400, time: 18, alt: 22, weapon: 'autocannon', vs: { inf: 1, veh: 0.9, air: 0, naval: 0.6, sub: 0, bld: 0.5 }, radius: 3.6, sight: 52, desc: 'Appui aérien rapproché' }),

  // ---------- Naval ----------
  patrol:   N({ names: ['Mk VI', 'Raptor', 'Type 22'], top: 'patrol', hp: 260, speed: 13, range: 24, dmg: 14, cd: 0.4, cost: 500, time: 9, weapon: 'autocannon', len: 9, desc: 'Patrouilleur rapide' }),
  barge:    N({ names: ['LCU-1700', 'Serna', 'Type 726'], top: 'barge', hp: 420, speed: 9, range: 0, dmg: 0, cd: 1, cost: 400, time: 8, weapon: 'none', transport: 10, len: 11, desc: 'Barge de débarquement, 10 fantassins' }),
  corvette: N({ names: ['LCS Freedom', 'Buyan-M', 'Type 056'], top: 'corvette', hp: 750, speed: 9, range: 36, dmg: 50, cd: 2, cost: 1100, time: 14, weapon: 'shell', splash: 3, len: 15, aux: [{ weapon: 'aamissile', range: 42, dmg: 60, cd: 4 }], desc: 'Canon et défense antiaérienne' }),
  frigate:  N({ names: ['FREMM', 'Amiral Gorchkov', 'Type 054A'], top: 'frigate', hp: 1100, speed: 8, range: 62, dmg: 210, cd: 9, cost: 1700, time: 18, weapon: 'cruise', splash: 6, asw: 42, len: 19, aux: [{ weapon: 'aamissile', range: 50, dmg: 70, cd: 3.5 }, { weapon: 'torpedo', range: 30, dmg: 160, cd: 7 }], desc: 'Missiles de croisière, lutte anti-sous-marine' }),
  destroyer:N({ names: ['Arleigh Burke', 'Sovremenny', 'Type 055'], top: 'destroyer', hp: 1800, speed: 7.5, range: 48, dmg: 90, cd: 2, cost: 2800, time: 24, weapon: 'shell', splash: 4, asw: 36, len: 24, radius: 5, aux: [{ weapon: 'aamissile', range: 58, dmg: 80, cd: 2.5 }, { weapon: 'cruise', range: 95, dmg: 260, cd: 14, splash: 7 }], needs: 'research', desc: 'Grand destroyer polyvalent' }),
  sub:      N({ names: ['Classe Virginia', 'Classe Iassen', 'Type 093'], model: 'sub', armor: 'sub', top: 'sub', hp: 700, speed: 8.5, range: 32, dmg: 230, cd: 6, cost: 2000, time: 20, weapon: 'torpedo', stealth: true, len: 18, needs: 'research', desc: 'Sous-marin furtif, torpilles' }),
  usv:      N({ names: ['Drone naval Mantas', 'Katran', 'JARI-USV'], top: 'usv', hp: 80, speed: 18, range: 3, dmg: 420, cd: 1, cost: 350, time: 6, weapon: 'kamikaze', kamikaze: true, drone: true, len: 5, radius: 1.6, vs: { inf: 0, veh: 0, air: 0, naval: 1.3, sub: 0, bld: 0.8 }, desc: 'Drone naval kamikaze' }),
};
for (const [k, u] of Object.entries(UNITS)) { u.kind = k; u.vs = { ...VS[u.weapon], ...(u.vs || {}) }; }

// power : production (+) ou consommation (-) d'énergie
export const BUILDINGS = {
  hq:       { name: 'Quartier général', cat: 'base', hp: 2000, w: 12, d: 12, h: 7, cost: 0, time: 0, income: 6, power: 25, floors: 2, cap: { inf: 20, veh: 10, air: 4 } },
  power:    { name: 'Centrale électrique', cat: 'base', hp: 900, w: 12, d: 10, h: 9, cost: 500, time: 10, power: 60, desc: '+60 énergie' },
  derrick:  { name: 'Derrick', cat: 'base', hp: 500, w: 6, d: 6, h: 4, cost: 500, time: 9, income: 9, onOil: true, desc: '+9 $/s sur une tache de pétrole' },
  barracks: { name: 'Caserne', cat: 'base', hp: 800, w: 10, d: 8, h: 5, cost: 400, time: 10, power: -10, desc: 'Infanterie' },
  factory:  { name: 'Usine de blindés', cat: 'base', hp: 1200, w: 14, d: 11, h: 7, cost: 800, time: 16, power: -20, needs: 'barracks', desc: 'Véhicules' },
  quarters: { name: 'Baraquements', cat: 'base', hp: 600, w: 10, d: 8, h: 4, cost: 300, time: 8, power: -5, cap: { inf: 12 }, needs: 'barracks', desc: 'Logement : +12 fantassins' },
  vhangar:  { name: 'Hangar à véhicules', cat: 'base', hp: 900, w: 14, d: 10, h: 6, cost: 500, time: 10, power: -5, cap: { veh: 8 }, needs: 'factory', desc: 'Abri : +8 véhicules ou hélicoptères' },
  ahangar:  { name: 'Hangar d\'aviation', cat: 'base', hp: 1000, w: 16, d: 12, h: 6, cost: 700, time: 12, power: -10, cap: { air: 4 }, needs: 'airbase', desc: 'Abri : +4 avions' },
  depot:    { name: 'Dépôt logistique', cat: 'base', hp: 900, w: 12, d: 9, h: 5, cost: 600, time: 10, income: 3, power: -5, heal: { r: 18, inf: 3, veh: 4 }, needs: 'barracks', desc: '+3 $/s, soigne, fait le plein des véhicules et des hélicos' },
  helipad:  { name: 'Héliport', cat: 'base', hp: 900, w: 19, d: 14, h: 4, cost: 1000, time: 16, power: -15, needs: 'factory', desc: 'Hélicoptères et drones' },
  airbase:  { name: 'Base aérienne', cat: 'base', hp: 1500, w: 34, d: 16, h: 6, cost: 1500, time: 20, power: -25, needs: 'factory', desc: 'Avions de combat, réarmement' },
  shipyard: { name: 'Chantier naval', cat: 'base', hp: 1300, w: 14, d: 12, h: 6, cost: 1000, time: 16, power: -20, shore: true, needs: 'factory', desc: 'Navires. À construire au bord d\'une eau profonde' },
  research: { name: 'Centre de recherche', cat: 'base', hp: 1000, w: 12, d: 12, h: 8, cost: 1200, time: 18, power: -15, cp: 45, needs: 'factory', desc: 'Points de commandement pour la roue technologique' },
  intel:    { name: 'Centre de renseignement', cat: 'base', hp: 1000, w: 12, d: 10, h: 7, cost: 1000, time: 14, power: -20, detect: 70, needs: 'barracks', desc: 'Détecte les unités furtives, débloque les agents' },
  repair:   { name: 'Atelier de réparation', cat: 'base', hp: 1000, w: 14, d: 12, h: 6, cost: 700, time: 12, power: -10, heal: { r: 20, veh: 14, air: 10, inf: 0 }, needs: 'factory', desc: 'Répare les véhicules et aéronefs proches' },
  bunker:   { name: 'Bunker', cat: 'def', hp: 1400, w: 6, d: 6, h: 2.5, cost: 400, time: 8, power: 0, range: 20, dmg: 7, cd: 0.22, weapon: 'mg', desc: 'Mitrailleuses, très résistant' },
  turret:   { name: 'Tourelle antichar', cat: 'def', hp: 700, w: 4, d: 4, h: 3, cost: 600, time: 9, power: -8, range: 28, dmg: 45, cd: 1.8, weapon: 'shell', splash: 2, needs: 'barracks', desc: 'Contre les blindés' },
  aasite:   { name: 'Site antiaérien', cat: 'def', hp: 700, w: 6, d: 6, h: 3, cost: 800, time: 10, power: -10, range: 52, dmg: 80, cd: 3, weapon: 'aamissile', needs: 'barracks', desc: 'Missiles sol-air' },
  coastal:  { name: 'Batterie côtière', cat: 'def', hp: 1200, w: 8, d: 8, h: 3, cost: 1000, time: 12, power: -12, range: 58, dmg: 120, cd: 4, weapon: 'shell', splash: 4, vs: { naval: 1.6, sub: 0 }, needs: 'factory', desc: 'Gros canon, efficace contre les navires' },
  wire:     { name: 'Barbelés', cat: 'def', hp: 150, w: 8, d: 2, h: 1.2, cost: 40, time: 2, obstacle: true, desc: 'Bloque le passage' },
  wall:     { name: 'Mur de béton', cat: 'def', hp: 900, w: 8, d: 2, h: 2.4, cost: 120, time: 4, obstacle: true, desc: 'Bloque le passage, résistant' },
  mines:    { name: 'Champ de mines', cat: 'def', hp: 60, w: 10, d: 10, h: 0.2, cost: 300, time: 5, mines: true, desc: 'Invisible pour l\'ennemi, explose au passage' },
  silo:     { name: 'Silo nucléaire', cat: 'super', hp: 2500, w: 12, d: 12, h: 4, cost: 3500, time: 40, power: -40, super: 'nuke', tech: 'strikes4', desc: 'Arme nucléaire tactique' },
  laser:    { name: 'Canon laser', cat: 'super', hp: 2000, w: 10, d: 10, h: 14, cost: 3000, time: 36, power: -50, super: 'laser', tech: 'hightech3', desc: 'Rayon laser de forte puissance' },
  missiles: { name: 'Batterie hypersonique', cat: 'super', hp: 2000, w: 14, d: 10, h: 5, cost: 2500, time: 30, power: -30, super: 'hyper', tech: 'strikes3', desc: 'Salve de missiles hypersoniques' },
};
for (const b of Object.values(BUILDINGS)) if (b.weapon) b.vs = { ...VS[b.weapon], ...(b.vs || {}) };
// Capacité : groupe d'une unité selon son bâtiment de production (les navires n'ont pas de limite)
export const CAP_OF = { barracks: 'inf', factory: 'veh', helipad: 'veh', airbase: 'air' };
export const CAP_NAMES = { inf: 'fantassins', veh: 'véhicules', air: 'avions' };
export const CAP_BLD = { inf: 'Baraquements', veh: 'Hangar à véhicules', air: 'Hangar d\'aviation' };
export const BUILD_CATS = { base: 'Base', def: 'Défense', super: 'Superarmes' };

// Superarmes : temps de charge (s)
export const SUPERS = {
  nuke:  { name: 'Frappe nucléaire', charge: 300, r: 36 },
  laser: { name: 'Rayon laser', charge: 200, r: 10 },
  hyper: { name: 'Missiles hypersoniques', charge: 150, r: 16 },
};

// Roue technologique : 6 branches × 4 niveaux. kind : power (pouvoir à activer), passive, unlock (bâtiment).
export const TECH = {
  intel: { name: 'Renseignement', nodes: [
    { id: 'recon', name: 'Drone d\'observation', kind: 'power', cd: 60, target: 'any', r: 40, desc: 'Révèle une zone 20 s' },
    { id: 'spysat', name: 'Satellite espion', kind: 'power', cd: 120, target: 'any', r: 95, desc: 'Révèle une large zone 30 s' },
    { id: 'sigint', name: 'Écoutes électroniques', kind: 'passive', desc: 'Tous les bâtiments ennemis sont révélés' },
    { id: 'fullmap', name: 'Constellation satellite', kind: 'power', cd: 240, target: 'self', desc: 'Révèle toute la carte 20 s' },
  ] },
  cyber: { name: 'Cyberguerre', nodes: [
    { id: 'jam', name: 'Brouillage', kind: 'power', cd: 75, target: 'enemy', r: 40, desc: 'Les ennemis de la zone ne tirent plus pendant 8 s' },
    { id: 'hack', name: 'Piratage bancaire', kind: 'power', cd: 150, target: 'self', desc: 'Vole jusqu\'à 1500 $ à chaque adversaire' },
    { id: 'cyberprod', name: 'Ver informatique', kind: 'power', cd: 180, target: 'self', desc: 'Production ennemie bloquée 30 s' },
    { id: 'blackout', name: 'Black-out', kind: 'power', cd: 240, target: 'self', desc: 'Réseaux électriques ennemis coupés 45 s' },
  ] },
  strikes: { name: 'Frappes', nodes: [
    { id: 'barrage', name: 'Barrage d\'artillerie', kind: 'power', cd: 90, target: 'enemy', r: 20, desc: '14 obus sur la zone' },
    { id: 'cruise', name: 'Missiles de croisière', kind: 'power', cd: 150, target: 'enemy', r: 10, desc: '3 missiles lourds' },
    { id: 'strikes3', name: 'Batterie hypersonique', kind: 'unlock', desc: 'Débloque la superarme' },
    { id: 'strikes4', name: 'Arme nucléaire', kind: 'unlock', desc: 'Débloque le silo nucléaire' },
  ] },
  hightech: { name: 'Haute technologie', nodes: [
    { id: 'armor', name: 'Blindage composite', kind: 'passive', desc: '+15 % de points de vie aux véhicules' },
    { id: 'aps', name: 'Protection active', kind: 'passive', desc: '30 % des roquettes et missiles interceptés' },
    { id: 'hightech3', name: 'Laser de puissance', kind: 'unlock', desc: 'Débloque le canon laser' },
    { id: 'railgun', name: 'Canons électromagnétiques', kind: 'passive', desc: 'Chars et navires : +25 % dégâts, +15 % portée' },
  ] },
  logistics: { name: 'Logistique', nodes: [
    { id: 'cash', name: 'Aide internationale', kind: 'power', cd: 180, target: 'self', desc: '+1500 $' },
    { id: 'prod', name: 'Économie de guerre', kind: 'passive', desc: 'Production 20 % plus rapide' },
    { id: 'cheap', name: 'Production de masse', kind: 'passive', desc: 'Unités 15 % moins chères' },
    { id: 'mobilize', name: 'Mobilisation générale', kind: 'power', cd: 120, target: 'self', desc: '8 fantassins au QG' },
  ] },
  morale: { name: 'Moral et soutien', nodes: [
    { id: 'medevac', name: 'Évacuation sanitaire', kind: 'passive', desc: 'Plus de blessés survivent et sont relevés' },
    { id: 'veteran', name: 'Vétérans', kind: 'passive', desc: '+20 % dégâts pour l\'infanterie' },
    { id: 'para', name: 'Parachutistes', kind: 'power', cd: 150, target: 'any', desc: '8 parachutistes largués sur la zone' },
    { id: 'heroes', name: 'Héros de la nation', kind: 'passive', desc: '+30 % de points de vie pour l\'infanterie' },
  ] },
};
export const TECH_COST = [1, 2, 3, 4];

export const BUILD_RADIUS = 34;      // distance max d'un bâtiment allié pour construire
export const START_MONEY = 3000;

export const MAP_SIZES = { small: 240, medium: 480, large: 1600 };
export const VILLAGES = { small: 0, medium: 2, large: 12 };   // villages en plus de celui du centre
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

export const DIFFICULTY = { easy: 0.35, normal: 1, hard: 1.45 };

export function unitStats(kind, faction, P) {
  const base = UNITS[kind], F = FACTIONS[faction];
  const m = F.mods[kind] || {};
  const tech = P?.tech || new Set();
  let hp = base.hp * (m.hp || 1), dmg = base.dmg * (m.dmg || 1), range = base.range * (m.range || 1), cost = base.cost * (m.cost || 1);
  if (tech.has('armor') && base.armor === 'veh') hp *= 1.15;
  if (tech.has('heroes') && base.armor === 'inf') hp *= 1.3;
  if (tech.has('veteran') && base.armor === 'inf') dmg *= 1.2;
  if (tech.has('railgun') && (base.weapon === 'shell')) { dmg *= 1.25; range *= 1.15; }
  if (tech.has('cheap')) cost *= 0.85;
  return { ...base, name: base.names[F.idx], hp: Math.round(hp), dmg, range, speed: base.speed * (m.speed || 1), cost: Math.round(cost) };
}
