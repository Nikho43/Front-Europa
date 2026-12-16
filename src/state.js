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
  opts: { gore: true, fow: true, size: 'medium', weather: 'clear', faction: 'nato', difficulty: 'normal' },
  oil: [],              // { x, z, taken: building|null }
  over: false,
  nextId: 1,
};

export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const dist2 = (ax, az, bx, bz) => (ax - bx) ** 2 + (az - bz) ** 2;

export function isEnemy(a, b) { return a !== b && a >= 0 && b >= 0; }
