// Roue technologique, pouvoirs de soutien, superarmes, charges de C4, minuteries.
import { G, rand, hostile } from './state.js';
import { TECH, TECH_COST, SUPERS, VS } from './config.js';
import { Unit } from './entities.js';
import { lob, splashDamage } from './combat.js';
import { explosion, nukeFx, beam, addEmitter } from './effects.js';
import { blastDecor } from './decor.js';
import { sfx } from './audio.js';

export const NODES = {};
for (const [b, br] of Object.entries(TECH)) br.nodes.forEach((n, i) => (NODES[n.id] = { ...n, branch: b, tier: i, cost: TECH_COST[i] }));

const say = (pi, msg) => { if (pi === G.me) G.log?.(msg); };

export function techState(P, id) {
  const n = NODES[id];
  if (P.tech.has(id)) return 'owned';
  if (n.tier > 0 && !P.tech.has(TECH[n.branch].nodes[n.tier - 1].id)) return 'locked';
  return P.cp >= n.cost ? 'buy' : 'poor';
}
export function buyTech(pi, id) {
  const P = G.players[pi], n = NODES[id];
  if (techState(P, id) !== 'buy') return false;
  P.cp -= n.cost; P.tech.add(id);
  // passifs de points de vie : on les applique aussi aux unités déjà sur le terrain
  const boost = id === 'armor' ? ['veh', 1.15] : id === 'heroes' ? ['inf', 1.3] : null;
  if (boost) for (const u of G.units) if (u.owner === pi && u.stats.armor === boost[0]) { u.maxHp = Math.round(u.maxHp * boost[1]); u.hp *= boost[1]; }
  if (id === 'railgun' || id === 'veteran') for (const u of G.units) if (u.owner === pi) {
    if (id === 'railgun' && u.stats.weapon === 'shell') { u.stats = { ...u.stats, dmg: u.stats.dmg * 1.25, range: u.stats.range * 1.15 }; }
    if (id === 'veteran' && u.inf) u.stats = { ...u.stats, dmg: u.stats.dmg * 1.2 };
  }
  say(pi, `Technologie acquise : ${n.name}`);
  return true;
}

// Pouvoirs disponibles : technologies « pouvoir » + superarmes construites
export function powersOf(pi) {
  const P = G.players[pi], list = [];
  for (const br of Object.values(TECH)) for (const n of br.nodes) if (n.kind === 'power' && P.tech.has(n.id)) {
    const left = Math.max(0, (P.cd[n.id] || 0) - G.time);
    list.push({ id: n.id, name: n.name, desc: n.desc, target: n.target, r: n.r, ready: left <= 0, frac: 1 - left / n.cd, left });
  }
  for (const b of G.buildings) if (b.owner === pi && b.stats.super && b.progress >= 1 && !b.dead) {
    const S = SUPERS[b.stats.super];
    list.push({ id: 'super:' + b.id, name: S.name, desc: b.stats.desc, target: 'enemy', r: S.r, ready: b.charge >= 1, frac: b.charge, left: (1 - b.charge) * S.charge, sup: true });
  }
  return list;
}

const fakeSrc = (pi, vs) => ({ owner: pi, dead: true, x: 0, z: 0, stats: { vs, radius: 0 } });

export function usePower(pi, id, x, z) {
  const P = G.players[pi], T = G.terrain;
  if (id.startsWith('super:')) {
    const b = G.buildings.find(b => 'super:' + b.id === id && !b.dead);
    if (!b || b.charge < 1) return false;
    b.charge = 0;
    superFire(b, x, z);
    return true;
  }
  const n = NODES[id];
  if (!n || !P.tech.has(id) || (P.cd[id] || 0) > G.time) return false;
  P.cd[id] = G.time + n.cd;
  const enemies = G.players.map((Q, i) => i).filter(i => hostile(pi, i) && G.players[i].alive);
  switch (id) {
    case 'recon': G.reveal.push({ x, z, r: 40, t: G.time + 20, owner: pi }); break;
    case 'spysat': G.reveal.push({ x, z, r: 95, t: G.time + 30, owner: pi }); break;
    case 'fullmap': G.reveal.push({ x: 0, z: 0, r: T.size, t: G.time + 20, owner: pi }); break;
    case 'jam':
      for (const u of G.units) if (hostile(pi, u.owner) && Math.hypot(u.x - x, u.z - z) < n.r) u.jamT = G.time + 8;
      for (const b of G.buildings) if (hostile(pi, b.owner) && Math.hypot(b.x - x, b.z - z) < n.r) b.jamT = G.time + 8;
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; beam(x, T.height(x, z) + 1, z, x + Math.cos(a) * n.r, T.height(x, z) + 1, z + Math.sin(a) * n.r, 0.6, 0x4080ff, 0.15); }
      say(pi, 'Zone brouillée 8 s');
      break;
    case 'hack': {
      let tot = 0;
      for (const e of enemies) { const k = Math.min(G.players[e].money, 1500); G.players[e].money -= k; tot += k; say(e, 'Cyberattaque : fonds détournés !'); }
      P.money += tot; say(pi, `Piratage : ${Math.round(tot)} $ récupérés`);
      break;
    }
    case 'cyberprod': for (const e of enemies) { G.players[e].cyberT = G.time + 30; say(e, 'Cyberattaque : production bloquée 30 s !'); } say(pi, 'Production ennemie bloquée 30 s'); break;
    case 'blackout': for (const e of enemies) { G.players[e].blackoutT = G.time + 45; say(e, 'Black-out : réseau électrique coupé !'); } say(pi, 'Réseaux ennemis coupés 45 s'); break;
    case 'barrage': {
      const s = { dmg: 110, splash: 6, vs: VS.artillery }, src = fakeSrc(pi, VS.artillery);
      for (let k = 0; k < 14; k++) lob(src, s, 'artillery', x - 70, T.height(x, z) + 60, z - 50, x, z, { spread: 18, delay: 1.5 + k * 0.35, flight: 2.2, apex: 20 });
      break;
    }
    case 'cruise': {
      const s = { dmg: 340, splash: 9, vs: VS.cruise }, src = fakeSrc(pi, VS.cruise);
      const hq = G.buildings.find(b => b.owner === pi) || { x: 0, z: 0 };
      for (let k = 0; k < 3; k++) lob(src, s, 'cruise', hq.x, T.height(hq.x, hq.z) + 8, hq.z, x, z, { spread: 4, delay: k * 0.7, apex: 25 });
      break;
    }
    case 'cash': P.money += 1500; say(pi, '+1500 $'); break;
    case 'mobilize': {
      const hq = G.buildings.find(b => b.owner === pi && b.type === 'hq') || G.buildings.find(b => b.owner === pi);
      if (hq) for (let k = 0; k < 8; k++) { const u = new Unit(pi, k % 4 === 3 ? 'rocket' : 'inf', hq.x + rand(-6, 6), hq.z + hq.d / 2 + 3 + rand(0, 4)); u.heading = 0; }
      break;
    }
    case 'para': {
      for (let k = 0; k < 8; k++) {
        const px = x + rand(-8, 8), pz = z + rand(-8, 8);
        if (!T.walkable(...T.cellOf(px, pz))) continue;
        const u = new Unit(pi, k % 4 === 3 ? 'rocket' : 'inf', px, pz);
        u.dropY = 34 + rand(0, 10);
        const chute = new G.THREE.Mesh(new G.THREE.SphereGeometry(1.6, 10, 6, 0, Math.PI * 2, 0, 1.2), new G.THREE.MeshLambertMaterial({ color: 0x6a6e5a }));
        chute.position.y = 4.2; u.mesh.add(chute); u.chute = chute; u.place();
      }
      say(pi, 'Parachutistes largués');
      break;
    }
  }
  return true;
}

function superFire(b, x, z) {
  const T = G.terrain, pi = b.owner, type = b.stats.super;
  for (const e of G.players.keys()) if (e !== pi && hostile(pi, e)) say(e, `Alerte : ${SUPERS[type].name} ennemie lancée !`);
  if (type === 'nuke') {
    sfx('alarm', x, z, 1); sfx('alarm', 0, 0, 1);
    for (const d of b.parts.info.doors || []) d.position.x += d.userData.door * 2.5;
    G.timers.push({ t: G.time + 6, f: () => {
      for (const d of b.parts.info.doors || []) d.position.x -= d.userData.door * 2.5;
      beam(x, T.height(x, z) + 120, z, x, T.height(x, z), z, 0.4, 0xffffff, 0.6);
      nukeFx(x, z); sfx('nuke', x, z, 1);
      const src = fakeSrc(pi, { inf: 1, veh: 1, air: 1, naval: 1, sub: 0.5, bld: 1 });
      splashDamage(x, z, 36, 1800, src, 'nuke', null, null, { air: true });
      T.crater(x, z, 15, 5); T.trees.blast(x, z, 55); blastDecor(x, z, 50);
      for (let k = 0; k < 8; k++) addEmitter(x + rand(-20, 20), T.height(x, z) + 1, z + rand(-20, 20), 60, 'fire', 1.6);
    } });
  } else if (type === 'laser') {
    sfx('laser', x, z, 1);
    const ox = b.x, oy = b.y + 13, oz = b.z;
    let px = x, pz = z; const a = rand(0, Math.PI * 2);
    const src = fakeSrc(pi, { inf: 1, veh: 1, air: 0, naval: 1, sub: 0, bld: 1.2 });
    for (let k = 0; k < 50; k++) G.timers.push({ t: G.time + k * 0.1, f: () => {
      px += Math.cos(a) * 0.9; pz += Math.sin(a) * 0.9;
      const gy = T.height(px, pz);
      beam(ox, oy, oz, px, gy, pz, 0.12, 0xff3020, 0.7);
      beam(px, gy + 200, pz, px, gy, pz, 0.12, 0xff6040, 1.2);
      if (k % 3 === 0) { explosion(px, gy + 0.5, pz, 0.9); T.crater(px, pz, 2.6, 0.8); }
      splashDamage(px, pz, 7, 90, src, 'artillery', null, null);
      T.trees.blast(px, pz, 6); blastDecor(px, pz, 6);
    } });
  } else if (type === 'hyper') {
    const s = { dmg: 380, splash: 10, vs: VS.ballistic }, src = fakeSrc(pi, VS.ballistic);
    for (let k = 0; k < 6; k++) lob(src, s, 'ballistic', b.x, b.y + 4, b.z, x, z, { spread: 15, delay: k * 0.4, flight: 3, apex: 90 });
  }
}

// À chaque pas : minuteries, C4, parachutes, nettoyage des zones révélées
export function updatePowers(dt) {
  for (let i = G.timers.length - 1; i >= 0; i--) if (G.timers[i].t <= G.time) { const f = G.timers[i].f; G.timers.splice(i, 1); f(); }
  for (let i = G.c4.length - 1; i >= 0; i--) {
    const c = G.c4[i];
    if (Math.random() < 0.1 && !c.b.dead) explosion(c.x, G.terrain.height(c.x, c.z) + 0.5, c.z, 0.05, true);
    if (c.t > G.time) continue;
    G.c4.splice(i, 1);
    if (c.b.dead) continue;
    explosion(c.x, c.b.y + 2, c.z, 2.2); sfx('boom', c.x, c.z, 1);
    c.b.takeDamage(Math.max(900, c.b.maxHp * 0.6), null, 'artillery', c.x, c.z);
  }
  G.reveal = G.reveal.filter(r => r.t > G.time);
  for (let i = G.sinking.length - 1; i >= 0; i--) {
    const s = G.sinking[i]; s.t += dt;
    s.m.position.y -= dt * 0.5; s.m.rotation.z += s.roll * dt * 0.15; s.m.rotation.x += dt * 0.04;
    if (s.t > 12) { G.scene.remove(s.m); G.sinking.splice(i, 1); }
  }
}

// IA : achète des technologies et utilise ses pouvoirs
export function aiPowers(pi) {
  const P = G.players[pi];
  if (P.cp > 0) {
    const pref = ['barrage', 'prod', 'armor', 'recon', 'cash', 'cruise', 'veteran', 'strikes3', 'cheap', 'jam', 'aps', 'medevac', 'strikes4', 'hightech3', 'spysat', 'hack', 'mobilize', 'para', 'railgun', 'heroes', 'cyberprod', 'blackout', 'sigint', 'fullmap'];
    const id = pref.find(i => techState(P, i) === 'buy');
    if (id) buyTech(pi, id);
  }
  const foes = G.buildings.filter(b => hostile(pi, b.owner) && !b.dead && !b.stats.obstacle && !b.stats.mines);
  if (!foes.length) return;
  const mine = G.buildings.filter(b => b.owner === pi);
  const hq = mine.find(b => b.type === 'hq') || mine[0];
  for (const p of powersOf(pi)) {
    if (!p.ready || Math.random() < 0.5) continue;
    let tgt = null;
    if (p.target === 'self') { if (p.id !== 'fullmap') tgt = [0, 0]; }
    else if (p.id === 'jam') {
      const t = hq && G.units.find(u => hostile(pi, u.owner) && !u.dead && Math.hypot(u.x - hq.x, u.z - hq.z) < 60);
      if (t) tgt = [t.x, t.z];
    } else if (p.id === 'para') {
      const d = foes.find(b => b.type === 'derrick') || foes[0]; tgt = [d.x + rand(-15, 15), d.z + rand(-15, 15)];
    } else {
      const order = p.sup ? ['hq', 'factory', 'airbase', 'research', 'power'] : ['derrick', 'power', 'barracks', 'factory', 'turret'];
      const sorted = foes.slice().sort((a, b) => ((order.indexOf(a.type) + 1) || 9) - ((order.indexOf(b.type) + 1) || 9));
      const t = sorted[Math.floor(Math.random() * Math.min(3, sorted.length))];
      tgt = [t.x, t.z];
    }
    if (tgt) usePower(pi, p.id, tgt[0], tgt[1]);
  }
}
