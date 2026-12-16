// IA adverse : économie, construction, production, vagues d'attaque, défense.
import { G, rand } from './state.js';
import { BUILDINGS, BUILD_RADIUS, unitStats } from './config.js';
import { Building } from './entities.js';

const ORDER = ['barracks', 'derrick', 'factory', 'derrick', 'turret', 'derrick', 'helipad', 'barracks', 'turret', 'derrick', 'factory', 'derrick', 'turret'];

export function initAI(P) {
  const d = G.opts.difficulty;
  P.ai = { t: rand(0, 1), step: 0, wave: d === 'hard' ? 8 : 10, waveT: { easy: 330, normal: 240, hard: 150 }[d] + rand(0, 30), gap: { easy: 100, normal: 70, hard: 50 }[d] };
}

export function canPlace(owner, type, x, z) {
  const st = BUILDINGS[type], T = G.terrain;
  if (!T.areaFree(x, z, st.w + 2, st.d + 2)) return false;
  if (st.onOil) {
    const o = G.oil.find(o => !o.taken && Math.hypot(o.x - x, o.z - z) < 3.5);
    if (!o) return false;
  }
  return G.buildings.some(b => b.owner === owner && !b.dead && Math.hypot(b.x - x, b.z - z) < BUILD_RADIUS + Math.max(b.w, b.d) / 2);
}

export function placeBuilding(owner, type, x, z) {
  const P = G.players[owner], st = BUILDINGS[type];
  if (st.onOil) { const o = G.oil.find(o => !o.taken && Math.hypot(o.x - x, o.z - z) < 3.5); if (o) { x = o.x; z = o.z; } }
  if (P.money < st.cost || !canPlace(owner, type, x, z)) return null;
  P.money -= st.cost;
  return new Building(owner, type, x, z, false);
}

function findSpot(owner, type, hq) {
  const st = BUILDINGS[type];
  if (st.onOil) {
    const free = G.oil.filter(o => !o.taken && canPlace(owner, type, o.x, o.z));
    free.sort((a, b) => Math.hypot(a.x - hq.x, a.z - hq.z) - Math.hypot(b.x - hq.x, b.z - hq.z));
    return free[0] ? [free[0].x, free[0].z] : null;
  }
  const T = G.terrain;
  // les tourelles vers le centre de la carte, les autres autour du QG
  for (let k = 0; k < 60; k++) {
    let a = rand(0, Math.PI * 2), r = rand(12, 26);
    if (type === 'turret') { a = Math.atan2(T.village.z - hq.z, T.village.x - hq.x) + rand(-0.9, 0.9); r = rand(20, 30); }
    if (type === 'helipad') r = rand(18, 30);
    const x = hq.x + Math.cos(a) * r, z = hq.z + Math.sin(a) * r;
    if (canPlace(owner, type, x, z)) return [x, z];
  }
  return null;
}

export function updateAI(P, dt) {
  const A = P.ai;
  A.t -= dt; if (A.t > 0) return;
  A.t = 1;
  const me = G.players.indexOf(P);
  const mine = G.buildings.filter(b => b.owner === me && !b.dead);
  const hq = mine.find(b => b.type === 'hq') || mine[0];
  if (!hq) return;
  const building = mine.some(b => b.progress < 1);

  // Construction
  if (!building) {
    let type = ORDER[A.step];
    if (!type && P.money > 1800 && Math.random() < 0.15) type = G.oil.some(o => !o.taken) && Math.random() < 0.6 ? 'derrick' : (Math.random() < 0.6 ? 'turret' : 'helipad');
    const st = BUILDINGS[type];
    if (st && P.money >= st.cost) {
      const spot = findSpot(me, type, hq);
      if (spot && placeBuilding(me, type, spot[0], spot[1])) A.step++;
      else if (!spot) A.step++;
    }
  }

  // Production
  const next = ORDER[A.step];
  const reserve = building || !next ? 0 : BUILDINGS[next].cost * 1.15;
  const padReady = mine.some(b => b.type === 'helipad' && b.progress >= 1);
  const nHeli = G.units.filter(u => u.owner === me && u.air).length;
  const saveForHeli = padReady && nHeli < 2 + Math.floor(A.wave / 8) ? unitStats('heli', P.faction).cost : 0;
  const armyCount = G.units.filter(u => u.owner === me).length;
  for (const b of mine.slice().sort((a, c) => (c.type === 'helipad') - (a.type === 'helipad'))) {
    if (b.progress < 1 || !b.stats.produces || b.queue.length >= 2 || armyCount >= 60) continue;
    const kind = b.type === 'barracks' ? (Math.random() < 0.6 ? 'inf' : 'rocket') : b.type === 'helipad' ? 'heli' : (Math.random() < 0.72 ? 'tank' : 'arty');
    if (P.money - unitStats(kind, P.faction).cost >= (kind === 'heli' ? 0 : Math.max(reserve, saveForHeli))) b.queueUnit(kind);
  }

  const army = G.units.filter(u => u.owner === me && !u.dead);
  const idle = army.filter(u => u.order === 'idle');

  // Défense : un ennemi près de la base ?
  let threat = null;
  for (const u of G.units) if (u.owner !== me && !u.dead) {
    if (mine.some(b => Math.hypot(b.x - u.x, b.z - u.z) < 35)) { threat = u; break; }
  }
  if (threat) for (const u of idle) if (Math.hypot(u.x - threat.x, u.z - threat.z) < 70) u.amoveTo(threat.x, threat.z);

  // Rassemblement des unités au repos devant la base
  const T = G.terrain;
  const gx = hq.x + (T.village.x - hq.x) * 0.25, gz = hq.z + (T.village.z - hq.z) * 0.25;
  for (const u of idle) if (Math.hypot(u.x - gx, u.z - gz) > 18 && !threat) u.moveTo(gx + rand(-8, 8), gz + rand(-8, 8));

  // Vague d'attaque
  A.waveT -= 1;
  if (army.length >= A.wave && A.waveT <= 0) {
    const targets = G.buildings.filter(b => b.owner !== me && !b.dead);
    if (targets.length) {
      // cible : joueur le plus proche, parfois le joueur humain
      targets.sort((a, b) => Math.hypot(a.x - hq.x, a.z - hq.z) - Math.hypot(b.x - hq.x, b.z - hq.z) + (a.owner === G.me ? -40 : 0) - (b.owner === G.me ? -40 : 0));
      const t = targets[0];
      for (const u of army) if (u.order === 'idle' || u.order === 'move') u.amoveTo(t.x + rand(-6, 6), t.z + rand(-6, 6));
      A.wave = Math.min(28, A.wave + 2);
      A.waveT = A.gap;
    }
  }
}
