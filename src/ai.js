// IA : économie, énergie, construction, production pondérée, missions spéciales, vagues d'attaque, défense, flotte.
import { G, rand, hostile } from './state.js';
import { BUILDINGS, BUILD_RADIUS, UNITS, unitStats } from './config.js';
import { Building } from './entities.js';

const ORDER = ['barracks', 'power', 'derrick', 'factory', 'derrick', 'turret', 'power', 'research', 'helipad', 'derrick', 'bunker', 'aasite',
  'intel', 'power', 'airbase', 'depot', 'shipyard', 'repair', 'power', 'factory', 'turret', 'aasite', 'missiles', 'power', 'silo', 'laser', 'coastal'];
const WEIGHTS = {
  inf: 4, rocket: 3, mg: 1.5, manpads: 1.2, medic: 1, sniper: 0.6, sf: 0.4, fpv: 0.8, engineer: 0.35, spy: 0.2,
  tank: 4, ifv: 2, apc: 1, heavy: 2, td: 1.5, arty: 1, caesar: 1, mlrs: 0.8, ballistic: 0.3, spaa: 1, sam: 0.5, ew: 0.4, recon: 0.6, supply: 0.8, wrecker: 0.4,
  heli: 3, uav: 1, loiter: 2, transheli: 0.2, fighter: 1, strike: 1, cas: 1,
  patrol: 1.5, corvette: 1.5, frigate: 1, destroyer: 0.8, sub: 0.8, usv: 1.2,
};

export function initAI(P) {
  const d = G.opts.difficulty;
  // facile : réfléchit 4× moins souvent, première vague après ~20 min, vagues petites et espacées
  P.ai = { t: rand(0, 1), step: 0, think: { easy: 4, normal: 1, hard: 0.8 }[d],
    wave: { easy: 5, normal: 10, hard: 8 }[d], waveInc: d === 'easy' ? 1 : 2, waveMax: d === 'easy' ? 12 : 30,
    waveT: { easy: 1200, normal: 240, hard: 150 }[d] + rand(0, 30), gap: { easy: 600, normal: 70, hard: 50 }[d], fleetT: 60 };
}

export const hasBuilt = (owner, type) => G.buildings.some(b => b.owner === owner && b.type === type && b.progress >= 1 && !b.dead);
export function buildReq(owner, type) {
  const st = BUILDINGS[type], P = G.players[owner];
  if (st.needs && !hasBuilt(owner, st.needs)) return BUILDINGS[st.needs].name;
  if (st.tech && !P.tech.has(st.tech)) return 'technologie de la roue';
  return null;
}
export function unitReq(owner, kind) {
  const u = UNITS[kind];
  if (!hasBuilt(owner, u.from)) return BUILDINGS[u.from].name;
  if (u.needs && !hasBuilt(owner, u.needs)) return BUILDINGS[u.needs].name;
  return null;
}

export function canPlace(owner, type, x, z, rot = 0) {
  const T = G.terrain;
  let st = BUILDINGS[type];
  if (rot & 1 && !st.shore && !st.onOil) st = { ...st, w: st.d, d: st.w };
  const pad = st.obstacle || st.mines ? 0 : 2;
  if (!T.areaFree(x, z, st.w + pad, st.d + pad)) return false;
  if (st.onOil && !G.oil.find(o => !o.taken && Math.hypot(o.x - x, o.z - z) < 3.5)) return false;
  if (st.shore && !T.nearestNav(x, z, Math.max(st.w, st.d) / 2 + 8)) return false;
  return G.buildings.some(b => b.owner === owner && !b.dead && !b.stats.obstacle && !b.stats.mines && Math.hypot(b.x - x, b.z - z) < BUILD_RADIUS + Math.max(b.w, b.d) / 2)
    || G.units.some(u => u.owner === owner && u.stats.buildAnchor && !u.dead && Math.hypot(u.x - x, u.z - z) < u.stats.buildAnchor);
}

export function placeBuilding(owner, type, x, z, rot = 0) {
  const P = G.players[owner], st = BUILDINGS[type];
  if (st.onOil) { const o = G.oil.find(o => !o.taken && Math.hypot(o.x - x, o.z - z) < 3.5); if (o) { x = o.x; z = o.z; } }
  if (P.money < st.cost || buildReq(owner, type) || !canPlace(owner, type, x, z, rot)) return null;
  P.money -= st.cost;
  return new Building(owner, type, x, z, false, rot);
}

function nearestFoeBase(me, from) {
  let best = null, bd = 1e9;
  for (const b of G.buildings) if (hostile(me, b.owner) && !b.dead) { const d = Math.hypot(b.x - from.x, b.z - from.z); if (d < bd) { bd = d; best = b; } }
  return best;
}

function findSpot(owner, type, hq) {
  const st = BUILDINGS[type], T = G.terrain;
  if (st.onOil) {
    const free = G.oil.filter(o => !o.taken && canPlace(owner, type, o.x, o.z));
    free.sort((a, b) => Math.hypot(a.x - hq.x, a.z - hq.z) - Math.hypot(b.x - hq.x, b.z - hq.z));
    return free[0] ? [free[0].x, free[0].z] : null;
  }
  const foe = nearestFoeBase(owner, hq) || T.village;
  const toFoe = Math.atan2(foe.z - hq.z, foe.x - hq.x);
  const mine = G.buildings.filter(b => b.owner === owner && !b.dead);
  for (let k = 0; k < 90; k++) {
    let a = rand(0, Math.PI * 2), r = rand(12, 28), cx = hq.x, cz = hq.z;
    if (st.weapon) { a = toFoe + rand(-0.9, 0.9); r = rand(20, 32); }
    if (type === 'helipad' || type === 'airbase') r = rand(20, 34);
    if (st.shore) { const b = mine[Math.floor(rand(0, mine.length))]; cx = b.x; cz = b.z; r = rand(14, 40); }
    if (k > 60) { const b = mine[Math.floor(rand(0, mine.length))]; cx = b.x; cz = b.z; }
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (canPlace(owner, type, x, z)) return [x, z];
  }
  return null;
}

function pickKind(me, from) {
  const kinds = Object.keys(UNITS).filter(k => UNITS[k].from === from && WEIGHTS[k] && !unitReq(me, k));
  let tot = kinds.reduce((a, k) => a + WEIGHTS[k], 0), r = rand(0, tot);
  for (const k of kinds) { r -= WEIGHTS[k]; if (r <= 0) return k; }
  return kinds[0];
}

export function updateAI(P, dt) {
  const A = P.ai;
  A.t -= dt; if (A.t > 0) return;
  A.t = A.think || 1;
  const me = G.players.indexOf(P);
  const mine = G.buildings.filter(b => b.owner === me && !b.dead);
  const hq = mine.find(b => b.type === 'hq') || mine[0];
  if (!hq) return;
  const building = mine.some(b => b.progress < 1);

  // Construction (avec priorité à l'énergie)
  let next = ORDER[A.step];
  while (next && (BUILDINGS[next].tech && !P.tech.has(BUILDINGS[next].tech))) {
    // superarme pas encore débloquée : on passe, on y reviendra plus tard
    if (!A.later) A.later = [];
    if (!A.later.includes(next)) A.later.push(next);
    A.step++; next = ORDER[A.step];
  }
  if (!next && A.later?.length) { const i = A.later.findIndex(t => P.tech.has(BUILDINGS[t].tech)); if (i >= 0) next = A.later.splice(i, 1)[0], A.step--; }
  if (!building) {
    let type = next;
    if (type && P.powUse - (BUILDINGS[type].power || 0) > P.powGen && type !== 'power' && BUILDINGS[type].power < 0) type = 'power';
    if (!type && P.money > 1800 && Math.random() < 0.15) type = P.powUse + 20 > P.powGen ? 'power' : G.oil.some(o => !o.taken) && Math.random() < 0.5 ? 'derrick' : ['turret', 'aasite', 'bunker', 'helipad', 'factory'][Math.floor(rand(0, 5))];
    const st = BUILDINGS[type];
    if (st && P.money >= st.cost && !buildReq(me, type)) {
      const spot = findSpot(me, type, hq);
      if (spot && placeBuilding(me, type, spot[0], spot[1])) { if (type === next) A.step++; }
      else if (!spot && type === next) A.step++;
    } else if (st && buildReq(me, type) && type === next) A.step++;
  }

  // Production
  const reserve = building || !next ? 0 : BUILDINGS[next].cost * 1.15;
  const army = G.units.filter(u => u.owner === me && !u.dead);
  if (army.length < 70) for (const b of mine) {
    if (b.progress < 1 || b.queue.length >= 2) continue;
    if (!Object.values(UNITS).some(u => u.from === b.type)) continue;
    const kind = pickKind(me, b.type); if (!kind) continue;
    const air = UNITS[kind].cat === 'air';
    if (P.money - unitStats(kind, P.faction, P).cost >= (air ? reserve * 0.5 : reserve)) b.queueUnit(kind);
  }

  const idle = army.filter(u => u.order === 'idle' && !u.naval && !u.downed);

  // Missions : sapeurs vers les derricks ennemis, espions vers le QG ennemi
  for (const u of idle) {
    if (u.stats.engineer) { const t = G.buildings.filter(b => hostile(me, b.owner) && b.type === 'derrick' && !b.dead).sort((a, c) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(c.x - u.x, c.z - u.z))[0]; if (t) u.mission('capture', t); }
    if (u.stats.spy) { const t = G.buildings.find(b => hostile(me, b.owner) && ['hq', 'power', 'research'].includes(b.type) && !b.dead); if (t) u.mission('infiltrate', t); }
  }

  // Véhicules à court de carburant : retour au dépôt ou au QG
  const fuelSpot = mine.find(b => b.type === 'depot' && b.progress >= 1) || hq;
  for (const u of army) if (u.vehicle && u.fuel !== null && u.fuel < 0.2 && (u.order === 'idle' || u.order === 'amove') && Math.hypot(u.x - fuelSpot.x, u.z - fuelSpot.z) > 18) u.moveTo(fuelSpot.x + rand(-8, 8), fuelSpot.z + fuelSpot.d / 2 + 6 + rand(0, 6));

  // Défense : un ennemi près de la base ?
  let threat = null;
  for (const u of G.units) if (hostile(me, u.owner) && !u.dead && !u.hidden) {
    if (mine.some(b => Math.hypot(b.x - u.x, b.z - u.z) < 35)) { threat = u; break; }
  }
  if (threat) for (const u of idle) if (Math.hypot(u.x - threat.x, u.z - threat.z) < 70 && u.stats.weapon !== 'none') u.amoveTo(threat.x, threat.z);

  // Rassemblement devant la base
  const foe = nearestFoeBase(me, hq);
  const T = G.terrain, fx = foe ? foe.x : T.village.x, fz = foe ? foe.z : T.village.z;
  const gx = hq.x + (fx - hq.x) * 0.12, gz = hq.z + (fz - hq.z) * 0.12;
  for (const u of idle) if (!u.goal && Math.hypot(u.x - gx, u.z - gz) > 18 && !threat && !u.plane) u.moveTo(gx + rand(-8, 8), gz + rand(-8, 8));

  // Vague d'attaque
  A.waveT -= A.think || 1;
  const land = army.filter(u => !u.naval && u.stats.weapon !== 'none' && !u.goal);
  if (land.length >= A.wave && A.waveT <= 0) {
    const targets = G.buildings.filter(b => hostile(me, b.owner) && !b.dead && !b.stats.obstacle && !b.stats.mines);
    if (targets.length) {
      targets.sort((a, b) => Math.hypot(a.x - hq.x, a.z - hq.z) - Math.hypot(b.x - hq.x, b.z - hq.z) + (a.owner === G.me ? -40 : 0) - (b.owner === G.me ? -40 : 0));
      const t = targets[0];
      for (const u of land) if (u.order === 'idle' || u.order === 'move') u.amoveTo(t.x + rand(-6, 6), t.z + rand(-6, 6));
      for (const u of army) if (u.stats.weapon === 'none' && (u.stats.resupply || u.stats.repairVeh || u.stats.jam || u.stats.heal) && u.order === 'idle') u.moveTo(t.x + (hq.x - t.x) * 0.25 + rand(-6, 6), t.z + (hq.z - t.z) * 0.25 + rand(-6, 6));
      A.wave = Math.min(A.waveMax || 30, A.wave + (A.waveInc || 2));
      A.waveT = A.gap;
    }
  }
  // Flotte : patrouille vers les côtes ennemies
  A.fleetT -= A.think || 1;
  const fleet = army.filter(u => u.naval && u.order === 'idle' && u.stats.weapon !== 'none');
  if (fleet.length >= 3 && A.fleetT <= 0 && foe) {
    A.fleetT = 60;
    const n = T.nearestNav(foe.x, foe.z, 90) || T.nearestNav(fx, fz, 150);
    if (n) for (const u of fleet) u.amoveTo(n[0] + rand(-10, 10), n[1] + rand(-10, 10));
  }
}
