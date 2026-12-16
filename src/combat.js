// Armes : balles, roquettes, obus, artillerie. Dégâts de zone, cratères, souffle.
import { G, rand } from './state.js';
import { explosion, tracer, muzzle, smokePuff, fireBurst, dust, kickBodies } from './effects.js';
import { sfx } from './audio.js';
import { distTo } from './entities.js';

const armorOf = e => (e.isBuilding ? 'bld' : e.stats.armor);

function hitEntity(e, dmg, vs, src, cause, ix, iz) {
  if (!e || e.dead) return;
  e.takeDamage(dmg * (vs[armorOf(e)] ?? 1), src, cause, ix, iz);
}

export function fire(src, t, s, mx, my, mz) {
  const T = G.terrain;
  const ty = t.isBuilding ? t.y + Math.min(3, t.stats.h * 0.5) : T.groundY(t.x, t.z) + (t.stats.armor === 'veh' ? 1.3 : 1.1);
  // point visé : pour un bâtiment, le bord le plus proche
  let tx = t.x, tz = t.z;
  if (t.isBuilding) {
    tx = Math.max(t.x - t.w / 2 + 0.5, Math.min(t.x + t.w / 2 - 0.5, src.x));
    tz = Math.max(t.z - t.d / 2 + 0.5, Math.min(t.z + t.d / 2 - 0.5, src.z));
  }
  switch (s.weapon) {
    case 'bullet': {
      muzzle(mx, my, mz, 0.6);
      sfx('rifle', mx, mz, 0.25);
      const hit = Math.random() < (t.stats?.armor === 'inf' ? 0.75 : 0.9);
      if (hit) {
        tracer(mx, my, mz, tx + rand(-0.3, 0.3), ty + rand(-0.3, 0.3), tz + rand(-0.3, 0.3));
        hitEntity(t, s.dmg, s.vs, src, 'bullet', src.x, src.z);
      } else {
        const mxp = tx + rand(-2.5, 2.5), mzp = tz + rand(-2.5, 2.5);
        tracer(mx, my, mz, mxp, T.height(mxp, mzp), mzp);
        dust(mxp, T.height(mxp, mzp), mzp, 0.3);
      }
      break;
    }
    case 'rocket':
      muzzle(mx, my, mz, 1.2); smokePuff(mx, my, mz, 0.8, 0.5);
      sfx('rocket', mx, mz, 0.5);
      G.projectiles.push({ kind: 'rocket', x: mx, y: my, z: mz, tx, ty, tz, t, src, s, speed: 42, life: 3 });
      break;
    case 'shell':
      muzzle(mx, my, mz, 2.2); smokePuff(mx, my, mz, 1, 0.35);
      sfx('cannon', mx, mz, 0.7);
      G.projectiles.push({ kind: 'shell', x: mx, y: my, z: mz, tx: tx + rand(-0.7, 0.7), ty, tz: tz + rand(-0.7, 0.7), t, src, s, speed: 95, life: 2 });
      break;
    case 'artillery': {
      muzzle(mx, my, mz, 3.5); smokePuff(mx, my, mz, 1.6, 0.4); smokePuff(mx, my, mz, 1.6, 0.5);
      sfx('artillery', mx, mz, 0.9);
      const d = Math.hypot(tx - mx, tz - mz), sc = 1 + d * 0.06;
      const ax = tx + rand(-sc, sc), az = tz + rand(-sc, sc);
      const flight = 1.2 + d / 28;
      G.projectiles.push({ kind: 'arty', sx: mx, sy: my, sz: mz, x: mx, y: my, z: mz, tx: ax, tz: az, ty: T.height(ax, az), t: null, src, s, flight, age: 0, apex: 10 + d * 0.45 });
      break;
    }
  }
}

export function updateProjectiles(dt) {
  const T = G.terrain;
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const p = G.projectiles[i];
    let done = false;
    if (p.kind === 'arty') {
      p.age += dt;
      const k = Math.min(1, p.age / p.flight);
      const ox = p.x, oy = p.y, oz = p.z;
      p.x = p.sx + (p.tx - p.sx) * k; p.z = p.sz + (p.tz - p.sz) * k;
      p.y = p.sy + (p.ty - p.sy) * k + p.apex * 4 * k * (1 - k);
      tracer(ox, oy, oz, p.x, p.y, p.z, [1, 0.7, 0.3]);
      if (k >= 1) done = true;
    } else {
      if (p.t && !p.t.dead && p.kind === 'rocket') {
        p.tx = p.t.isBuilding ? p.tx : p.t.x; p.tz = p.t.isBuilding ? p.tz : p.t.z;
      }
      const dx = p.tx - p.x, dy = p.ty - p.y, dz = p.tz - p.z, d = Math.hypot(dx, dy, dz);
      const st = p.speed * dt;
      const ox = p.x, oy = p.y, oz = p.z;
      if (d <= st) { p.x = p.tx; p.y = p.ty; p.z = p.tz; done = true; }
      else { p.x += dx / d * st; p.y += dy / d * st; p.z += dz / d * st; }
      if (p.kind === 'rocket') { smokePuff(p.x, p.y, p.z, 0.5, 0.55); fireBurst(p.x, p.y, p.z, 0.3); }
      else tracer(ox, oy, oz, p.x, p.y, p.z, [1, 0.8, 0.4]);
      p.life -= dt; if (p.life <= 0) done = true;
    }
    if (done) { impact(p); G.projectiles.splice(i, 1); }
  }
}

function impact(p) {
  const T = G.terrain, s = p.s;
  const gy = T.height(p.x, p.z);
  const onGround = p.y - gy < 1.5;
  if (p.kind === 'rocket') {
    explosion(p.x, p.y - 0.5, p.z, 0.55);
    sfx('boomSmall', p.x, p.z, 0.6);
    if (p.t && !p.t.dead) hitEntity(p.t, s.dmg, s.vs, p.src, 'rocket', p.x, p.z);
    splashDamage(p.x, p.z, 1.8, s.dmg * 0.3, p.src, 'rocket', p.t);
    if (onGround) T.crater(p.x, p.z, 1.4, 0.35);
    T.trees.blast(p.x, p.z, 2.5);
  } else if (p.kind === 'shell') {
    explosion(p.x, p.y - 0.5, p.z, 0.8);
    sfx('boomSmall', p.x, p.z, 0.8);
    if (p.t && !p.t.dead && distTo(p.t, p.x, p.z) < 2.5) hitEntity(p.t, s.dmg, s.vs, p.src, 'shell', p.x, p.z);
    splashDamage(p.x, p.z, s.splash || 3, s.dmg * 0.4, p.src, 'shell', p.t);
    if (onGround) T.crater(p.x, p.z, 2.2, 0.7);
    T.trees.blast(p.x, p.z, 4);
    kickBodies(p.x, p.z, 3.5, 7);
  } else {
    explosion(p.x, gy + 0.5, p.z, 1.6);
    sfx('boom', p.x, p.z, 1);
    splashDamage(p.x, p.z, s.splash || 6, s.dmg, p.src, 'artillery');
    T.crater(p.x, p.z, 4.2, 1.5);
    T.trees.blast(p.x, p.z, 8);
    kickBodies(p.x, p.z, 7, 12);
  }
}

// Dégâts de zone avec atténuation ; touche aussi bâtiments et maisons du village.
export function splashDamage(x, z, r, dmg, src, cause, exclude) {
  const vs = src?.stats?.vs || { inf: 1, veh: 1, bld: 1 };
  for (const u of G.units) {
    if (u.dead || u === exclude) continue;
    const d = Math.hypot(u.x - x, u.z - z);
    if (d < r + u.stats.radius) hitEntity(u, dmg * (1 - d / (r + u.stats.radius + 0.01)) * (u.owner === src?.owner ? 0.5 : 1), vs, src, cause, x, z);
  }
  for (const list of [G.buildings, G.props]) for (const b of list) {
    if (b.dead || b === exclude) continue;
    const d = distTo(b, x, z);
    if (d < r) hitEntity(b, dmg * (1 - d / r) * 0.8, vs, src, cause, x, z);
  }
}
