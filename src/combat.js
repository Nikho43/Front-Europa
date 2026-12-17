// Armes : balles, roquettes, missiles, obus, artillerie, salves, balistique, bombes, torpilles, drones kamikazes.
import { G, rand, allied } from './state.js';
import { explosion, tracer, muzzle, smokePuff, fireBurst, dust, kickBodies, waterSplash } from './effects.js';
import { sfx } from './audio.js';
import { distTo, armorOf, aimY } from './entities.js';
import { blastDecor } from './decor.js';

function hitEntity(e, dmg, vs, src, cause, ix, iz) {
  if (!e || e.dead) return;
  e.takeDamage(dmg * (vs[armorOf(e)] ?? 1), src, cause, ix, iz);
}

// gros projectiles balistiques : puissance de l'explosion, cratère (rayon, profondeur), traînée
const HEAVY = {
  artillery: { p: 1.6, cr: 4.2, cd: 1.5, snd: 'artillery' },
  mlrs:      { p: 1.3, cr: 3.4, cd: 1.1, snd: 'rocket', trail: true },
  ballistic: { p: 3.2, cr: 7.5, cd: 2.6, snd: 'rocket', trail: true },
  bomb:      { p: 2.4, cr: 5.5, cd: 2, snd: null },
  cruise:    { p: 2.1, cr: 4.6, cd: 1.6, snd: 'rocket', trail: true },
  strike:    { p: 1.9, cr: 4.5, cd: 1.6, snd: null },
};
const HOMING = {
  rocket:    { speed: 42, life: 3, p: 0.55 },
  missile:   { speed: 48, life: 4, p: 0.7, trail: 0.7 },
  aamissile: { speed: 80, life: 3, p: 0.6, trail: 0.85 },
  fpv:       { speed: 30, life: 5, p: 0.7, trail: 0.3 },
  kamikaze:  { speed: 38, life: 4, p: 1.4 },
};
export const JAMMABLE = new Set(['missile', 'aamissile', 'fpv', 'kamikaze', 'cruise']);

export function fire(src, t, s, mx, my, mz) {
  const T = G.terrain;
  const ty = aimY(t);
  let tx = t.x, tz = t.z;
  if (t.isBuilding) {
    tx = Math.max(t.x - t.w / 2 + 0.5, Math.min(t.x + t.w / 2 - 0.5, src.x));
    tz = Math.max(t.z - t.d / 2 + 0.5, Math.min(t.z + t.d / 2 - 0.5, src.z));
  }
  const w = s.weapon;
  if (w === 'bullet' || w === 'mg' || w === 'sniper' || w === 'autocannon') {
    const ac = w === 'autocannon';
    muzzle(mx, my, mz, ac ? 1 : 0.6);
    sfx(ac ? 'cannonSmall' : w === 'sniper' ? 'sniper' : 'rifle', mx, mz, w === 'sniper' ? 0.6 : 0.25);
    const acc = w === 'sniper' ? 0.95 : (t.stats?.armor === 'inf' ? 0.72 : 0.9);
    if (Math.random() < acc) {
      tracer(mx, my, mz, tx + rand(-0.3, 0.3), ty + rand(-0.3, 0.3), tz + rand(-0.3, 0.3), ac ? [1, 0.6, 0.25] : undefined);
      hitEntity(t, s.dmg, s.vs, src, w === 'sniper' ? 'sniper' : 'bullet', src.x, src.z);
      if (ac) { explosion(tx, ty, tz, 0.18, t.air); if (!t.air) splashDamage(tx, tz, 1.2, s.dmg * 0.3, src, 'bullet', t); }
    } else {
      const mxp = tx + rand(-2.5, 2.5), mzp = tz + rand(-2.5, 2.5);
      tracer(mx, my, mz, mxp, T.height(mxp, mzp), mzp);
      dust(mxp, T.height(mxp, mzp), mzp, ac ? 0.6 : 0.3);
    }
    return;
  }
  if (HOMING[w]) {
    const h = HOMING[w];
    if (w !== 'kamikaze') { muzzle(mx, my, mz, 1.1); smokePuff(mx, my, mz, 0.8, 0.5); sfx('rocket', mx, mz, 0.5); }
    G.projectiles.push({ kind: 'homing', w, x: mx, y: my, z: mz, tx, ty, tz, t, src, s, speed: h.speed, life: h.life, p: h.p, trail: h.trail, owner: src.owner });
    return;
  }
  if (w === 'shell') {
    muzzle(mx, my, mz, 2.2); smokePuff(mx, my, mz, 1, 0.35);
    sfx('cannon', mx, mz, 0.7);
    // un obus de char est fait pour les blindés : contre des fantassins il rate souvent (impact à 2,5–5 m)
    let ex = rand(-0.7, 0.7), ez = rand(-0.7, 0.7);
    if (t && t.stats?.armor === 'inf' && Math.random() < 0.45) { const a = rand(0, Math.PI * 2), r = rand(2.5, 5); ex = Math.cos(a) * r; ez = Math.sin(a) * r; }
    G.projectiles.push({ kind: 'shell', x: mx, y: my, z: mz, tx: tx + ex, ty, tz: tz + ez, t, src, s, speed: 95, life: 2, owner: src.owner });
    return;
  }
  if (w === 'torpedo') {
    sfx('splash', mx, mz, 0.5); waterSplash(mx, mz, 0.3);
    G.projectiles.push({ kind: 'torpedo', x: mx, y: T.waterLevel - 0.4, z: mz, tx, ty: T.waterLevel - 0.4, tz, t, src, s, speed: 22, life: 6, owner: src.owner });
    return;
  }
  if (HEAVY[w]) {
    const n = s.salvo || 1;
    for (let k = 0; k < n; k++) lob(src, s, w, mx, my, mz, tx, tz, { delay: k * 0.2 });
  }
}

// tir courbe : artillerie, roquettes de salve, missile balistique, bombe, missile de croisière
export function lob(src, s, w, mx, my, mz, tx, tz, opts = {}) {
  const T = G.terrain, H = HEAVY[w];
  if (G.over) return;
  if (w === 'artillery') { muzzle(mx, my, mz, 3.5); smokePuff(mx, my, mz, 1.6, 0.4); smokePuff(mx, my, mz, 1.6, 0.5); }
  else if (H.trail) { muzzle(mx, my, mz, 2); for (let k = 0; k < 4; k++) smokePuff(mx + rand(-1, 1), my, mz + rand(-1, 1), 1.4, 0.55); }
  if (H.snd) sfx(H.snd, mx, mz, 0.9);
  const d = Math.hypot(tx - mx, tz - mz), sc = opts.spread ?? (w === 'bomb' ? 1 : 1 + d * (w === 'ballistic' ? 0.02 : 0.06));
  const ax = tx + rand(-sc, sc), az = tz + rand(-sc, sc);
  const flight = opts.flight ?? (w === 'bomb' ? 1.1 : w === 'cruise' ? 1 + d / 45 : 1.2 + d / (w === 'ballistic' ? 22 : 28));
  const apex = opts.apex ?? (w === 'bomb' ? 0 : w === 'cruise' ? 6 + d * 0.05 : w === 'ballistic' ? 40 + d * 0.5 : 10 + d * 0.45);
  G.projectiles.push({ kind: 'arty', w, sx: mx, sy: my, sz: mz, x: mx, y: my, z: mz, tx: ax, tz: az, ty: T.height(ax, az), t: null, src, s, flight, age: -(opts.delay || 0), apex, owner: src?.owner ?? -1, jam: JAMMABLE.has(w) });
}

export function updateProjectiles(dt) {
  const T = G.terrain;
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const p = G.projectiles[i];
    let done = false;
    if (p.kind === 'arty') {
      p.age += dt;
      if (p.age < 0) continue;
      const k = Math.min(1, p.age / p.flight);
      const ox = p.x, oy = p.y, oz = p.z;
      p.x = p.sx + (p.tx - p.sx) * k; p.z = p.sz + (p.tz - p.sz) * k;
      p.y = p.sy + (p.ty - p.sy) * k + p.apex * 4 * k * (1 - k);
      if (p.w === 'bomb') p.y = p.sy + (p.ty - p.sy) * k * k;
      tracer(ox, oy, oz, p.x, p.y, p.z, [1, 0.7, 0.3]);
      if (HEAVY[p.w].trail && Math.random() < 0.7) smokePuff(p.x, p.y, p.z, p.w === 'ballistic' ? 1.4 : 0.8, 0.6);
      if (k >= 1) done = true;
    } else if (p.kind === 'torpedo') {
      if (p.t && !p.t.dead) { p.tx = p.t.x; p.tz = p.t.z; }
      const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz), st = p.speed * dt;
      if (d <= st + 1) done = true; else { p.x += dx / d * st; p.z += dz / d * st; }
      if (!T.isNavXZ(p.x, p.z) && T.height(p.x, p.z) > T.waterLevel) done = true;
      if (Math.random() < 0.6) smokePuff(p.x, T.waterLevel + 0.1, p.z, 0.5, 0.85);
      p.life -= dt; if (p.life <= 0) done = true;
    } else {
      if (p.t && !p.t.dead && (p.kind === 'homing') && !p.t.isBuilding) { p.tx = p.t.x; p.tz = p.t.z; p.ty = aimY(p.t); }
      const dx = p.tx - p.x, dy = p.ty - p.y, dz = p.tz - p.z, d = Math.hypot(dx, dy, dz);
      const st = p.speed * dt;
      const ox = p.x, oy = p.y, oz = p.z;
      if (d <= st) { p.x = p.tx; p.y = p.ty; p.z = p.tz; done = true; }
      else { p.x += dx / d * st; p.y += dy / d * st; p.z += dz / d * st; }
      if (p.kind === 'homing') {
        if (p.w === 'kamikaze') { if (Math.random() < 0.5) smokePuff(p.x, p.y, p.z, 0.4, 0.3); }
        else { smokePuff(p.x, p.y, p.z, 0.5, p.trail ?? 0.55); if (p.w !== 'fpv') fireBurst(p.x, p.y, p.z, 0.3); }
      } else tracer(ox, oy, oz, p.x, p.y, p.z, [1, 0.8, 0.4]);
      p.life -= dt; if (p.life <= 0) done = true;
    }
    if (done) { impact(p); G.projectiles.splice(i, 1); }
  }
}

// détruit un projectile en vol (brouillage, protection active)
export function intercept(p) {
  const i = G.projectiles.indexOf(p); if (i < 0) return;
  G.projectiles.splice(i, 1);
  explosion(p.x, p.y, p.z, 0.4, true);
}

function impact(p) {
  const T = G.terrain, s = p.s;
  const gy = T.height(p.x, p.z);
  const onGround = p.y - gy < 1.5;
  const wet = gy < T.waterLevel;
  if (p.kind === 'homing') {
    const air = p.t?.air && !p.t.dead;
    const pw = p.p * (p.w === 'kamikaze' ? 1 : 1);
    explosion(p.x, p.y - 0.5, p.z, pw, air);
    sfx(p.w === 'kamikaze' ? 'boom' : 'boomSmall', p.x, p.z, 0.6);
    if (p.t && !p.t.dead && (distTo(p.t, p.x, p.z) < 3 || air)) hitEntity(p.t, s.dmg, s.vs, p.src, p.w === 'aamissile' ? 'missile' : 'rocket', p.x, p.z);
    if (!air) {
      splashDamage(p.x, p.z, p.w === 'kamikaze' ? 4 : 1.8, s.dmg * 0.3, p.src, 'rocket', p.t, s.vs);
      if (onGround && !wet) T.crater(p.x, p.z, 1.4 * pw / 0.55, 0.35);
      T.trees.blast(p.x, p.z, 2.5); blastDecor(p.x, p.z, 2.5);
    }
  } else if (p.kind === 'shell') {
    explosion(p.x, p.y - 0.5, p.z, 0.85);
    sfx('boomSmall', p.x, p.z, 0.8);
    if (p.t && !p.t.dead && distTo(p.t, p.x, p.z) < 2.5) hitEntity(p.t, s.dmg, s.vs, p.src, 'shell', p.x, p.z);
    splashDamage(p.x, p.z, s.splash || 3, s.dmg * 0.4, p.src, 'shell', p.t, s.vs);
    if (onGround && !wet) T.crater(p.x, p.z, 2.2, 0.7);
    T.trees.blast(p.x, p.z, 4); blastDecor(p.x, p.z, 4);
    kickBodies(p.x, p.z, 3.5, 7);
  } else if (p.kind === 'torpedo') {
    waterSplash(p.x, p.z, 1.6); sfx('boom', p.x, p.z, 0.8);
    if (p.t && !p.t.dead && distTo(p.t, p.x, p.z) < 3.5) hitEntity(p.t, s.dmg, s.vs, p.src, 'shell', p.x, p.z);
  } else {
    const H = HEAVY[p.w] || HEAVY.artillery;
    explosion(p.x, gy + 0.5, p.z, H.p);
    sfx('boom', p.x, p.z, 1);
    const r = (s.splash || 6) * (p.w === 'ballistic' ? 1 : 1);
    splashDamage(p.x, p.z, r, s.dmg, p.src, 'artillery', null, s.vs);
    if (!wet) T.crater(p.x, p.z, H.cr, H.cd);
    T.trees.blast(p.x, p.z, r * 1.3); blastDecor(p.x, p.z, r * 1.3);
    kickBodies(p.x, p.z, r * 1.2, 12);
  }
}

// Dégâts de zone avec atténuation ; touche aussi bâtiments et maisons du village.
export function splashDamage(x, z, r, dmg, src, cause, exclude, vs, opts = {}) {
  vs = vs || src?.stats?.vs || { inf: 1, veh: 1, naval: 1, bld: 1 };
  for (const u of G.units) {
    if (u.dead || u === exclude || u.inside) continue;
    if (u.air && !opts.air) continue;
    if (u.sub && !opts.sub) continue;
    const d = Math.hypot(u.x - x, u.z - z);
    if (d < r + u.stats.radius) hitEntity(u, dmg * (1 - d / (r + u.stats.radius + 0.01)) * (src && allied(u.owner, src.owner) ? 0.5 : 1), vs, src, cause, x, z);
  }
  for (const list of [G.buildings, G.props]) for (const b of list) {
    if (b.dead || b === exclude) continue;
    const d = distTo(b, x, z);
    if (d < r) hitEntity(b, dmg * (1 - d / r) * 0.8, vs, src, cause, x, z);
  }
}
