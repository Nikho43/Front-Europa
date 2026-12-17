// État global partagé entre les modules.
export const G = {
  THREE: null,
  scene: null, camera: null, renderer: null,
  terrain: null,
  players: [],          // { id, faction, money, isAI, alive, color }
  me: 0,                // index du joueur humain
  units: [], buildings: [], props: [],   // props = maisons du village (neutres)
  projectiles: [],
  selection: new Set(),
  time: 0,
  opts: { gore: true, fow: true, size: 'medium', weather: 'clear', faction: 'nato', difficulty: 'normal', gfx: 'std', vol: 0.5 },
  oil: [],              // { x, z, taken: building|null }
  over: false,
  reveal: [],
  c4: [], timers: [], sinking: [],           // zones révélées temporairement { x, z, r, t, owner }
  slots: null,          // configuration de partie (menu)
  nextId: 1,
};

export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const dist2 = (ax, az, bx, bz) => (ax - bx) ** 2 + (az - bz) ** 2;

// Camps : deux joueurs de la même équipe sont alliés (vision partagée, pas de tir ami).
export function hostile(a, b) { return a !== b && a >= 0 && b >= 0 && G.players[a].team !== G.players[b].team; }
export function allied(a, b) { return a === b || (a >= 0 && b >= 0 && G.players[a].team === G.players[b].team); }
export const isEnemy = hostile;
