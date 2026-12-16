// Unités et bâtiments : déplacement, combat, production, destruction.
import { G, rand, clamp } from './state.js';
import { FACTIONS, BUILDINGS, PROPS, unitStats } from './config.js';
import { makeSoldier, makeVehicle, makeHeli, makeStructure, makeRing, mat } from './models.js';
import { requestPath } from './pathfinding.js';
import { fire, splashDamage } from './combat.js';
import { explosion, throwBody, bloodDecal, bloodSpray, addEmitter, smokePuff, dust, fireBurst, addTrack } from './effects.js';
import { sfx } from './audio.js';

const TAU = Math.PI * 2;
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

export function distTo(e, x, z) {
  if (e.isBuilding) {
    const dx = Math.max(Math.abs(x - e.x) - e.w / 2, 0), dz = Math.max(Math.abs(z - e.z) - e.d / 2, 0);
    return Math.hypot(dx, dz);
  }
  return Math.max(0, Math.hypot(e.x - x, e.z - z) - e.stats.radius);
}
export const armorOf = e => (e.isBuilding ? 'bld' : e.stats.armor);
export function canHit(src, t) { return (src.stats.vs?.[armorOf(t)] ?? 1) > 0; }
// hauteur visée sur une cible
export function aimY(t) {
  if (t.isBuilding) return t.y + Math.min(3, t.stats.h * 0.5);
  if (t.air) return t.y - 0.5;
  return G.terrain.groundY(t.x, t.z) + (t.vehicle ? 1.3 : 1.1);
}

// ===================== UNITÉS =====================
export class Unit {
  constructor(owner, kind, x, z) {
    const P = G.players[owner], F = FACTIONS[P.faction];
    this.id = G.nextId++; this.owner = owner; this.kind = kind; this.isUnit = true;
    this.stats = unitStats(kind, P.faction);
    this.hp = this.maxHp = this.stats.hp;
    this.x = x; this.z = z; this.heading = rand(0, TAU); this.turretA = this.heading;
    this.vehicle = this.stats.armor === 'veh';
    this.air = this.stats.armor === 'air';
    this.mesh = this.air ? makeHeli(F, P.faction) : this.vehicle ? makeVehicle(F, kind) : makeSoldier(F, kind);
    this.y = G.terrain.groundY(x, z) + (this.air ? 2 : 0); this.tilt = 0; this.trackD = 0;
    this.ring = makeRing(this.stats.radius + 0.4, 0x5dff6a); this.ring.visible = false; this.ring.position.y = 0.12;
    this.mesh.add(this.ring);
    G.scene.add(this.mesh);
    this.path = []; this.target = null; this.order = 'idle'; this.cd = rand(0, 1);
    this.scan = rand(0, 0.5); this.repath = 0; this.walk = 0; this.moving = false;
    this.stuckT = 0; this.lastX = x; this.lastZ = z; this.stucks = 0; this.dest = null;
    this.place();
    G.units.push(this);
  }
  place() {
    const T = G.terrain, y = T.groundY(this.x, this.z);
    if (this.air) {
      this.mesh.position.set(this.x, this.y + Math.sin(G.time * 1.7 + this.id) * 0.25, this.z);
      this.mesh.rotation.order = 'YXZ';
      this.mesh.rotation.set(this.tilt, this.heading, 0);
      const r = this.mesh.userData.rotors; if (r) r.forEach((m, k) => (m.rotation.y += (k % 2 ? -0.9 : 0.9)));
      const tr = this.mesh.userData.tail; if (tr) tr.rotation.x += 1.2;
      return;
    }
    this.mesh.position.set(this.x, y, this.z);
    this.mesh.rotation.set(0, this.heading, 0);
    if (this.vehicle) {
      const f = 2, sx = Math.sin(this.heading), cz = Math.cos(this.heading);
      const pitch = Math.atan2(T.height(this.x + sx * f, this.z + cz * f) - T.height(this.x - sx * f, this.z - cz * f), 2 * f);
      const roll = Math.atan2(T.height(this.x + cz * 1.5, this.z - sx * 1.5) - T.height(this.x - cz * 1.5, this.z + sx * 1.5), 3);
      this.mesh.rotation.order = 'YXZ';
      this.mesh.rotation.x = -pitch; this.mesh.rotation.z = roll;
      this.mesh.userData.turret.rotation.y = this.turretA - this.heading;
    }
  }
  setPath(x, z) {
    if (this.air) { this.path = [[x, z]]; return; }
    requestPath(this, x, z);
  }
  moveTo(x, z, keepTarget = false) {
    this.path = [];
    this.setPath(x, z);
    this.dest = [x, z];
    if (!keepTarget) { this.target = null; this.order = 'move'; this.amove = null; }
    this.stucks = 0;
  }
  amoveTo(x, z) { this.moveTo(x, z); this.order = 'amove'; this.amove = [x, z]; }
  attack(t) {
    if (!canHit(this, t)) { this.moveTo(t.x, t.z); return; }
    this.amove = null; this.target = t; this.order = 'attack'; this.path = []; this.repath = 0; }
  stop() { this.path = []; this.target = null; this.order = 'idle'; this.amove = null; }

  findTarget(radius) {
    let best = null, bd = radius;
    for (const u of G.units) if (u.owner !== this.owner && !u.dead && canHit(this, u)) {
      const d = distTo(u, this.x, this.z); if (d < bd) { bd = d; best = u; }
    }
    if (!best && canHit(this, { isBuilding: true })) for (const b of G.buildings) if (b.owner !== this.owner && b.owner >= 0 && !b.dead) {
      const d = distTo(b, this.x, this.z); if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  update(dt) {
    const s = this.stats;
    this.cd -= dt;
    if (this.target && this.target.dead) this.target = null;
    if (!this.target && (this.order === 'attack' || this.order === 'engage')) {
      if (this.amove) { this.setPath(this.amove[0], this.amove[1]); this.order = 'amove'; }
      else { this.order = 'idle'; this.path = []; }
    }

    // acquisition automatique
    this.scan -= dt;
    if (this.scan <= 0) {
      this.scan = 0.4;
      if (!this.target && (this.order === 'idle' || this.order === 'amove' || (this.order === 'move' && this.kind === 'tank'))) {
        const t = this.findTarget(s.range + (this.order === 'move' ? 0 : 5));
        if (t) { this.target = t; if (this.order !== 'move') { this.order = 'engage'; this.repath = 0; } }
      }
    }

    let wantMove = this.path.length > 0;
    const t = this.target;
    let inRange = false;
    if (t) {
      const d = distTo(t, this.x, this.z);
      inRange = d <= s.range && (!s.minRange || d >= s.minRange);
      if (this.order === 'attack' || this.order === 'engage') {
        if (!inRange) {
          if (this.order === 'engage' && d > s.range + (this.amove ? 25 : 10)) { this.target = null; }
          else {
            this.repath -= dt;
            if ((this.repath <= 0 || !this.path.length) && !this.pathPending) {
              this.repath = this.air ? 0.3 : 1.5;
              if (s.minRange && d < s.minRange) {
                const a = Math.atan2(this.x - t.x, this.z - t.z);
                this.setPath(this.x + Math.sin(a) * 12, this.z + Math.cos(a) * 12);
              } else if (this.air) {
                const a = Math.atan2(this.x - t.x, this.z - t.z), r = s.range * 0.8;
                this.setPath(t.x + Math.sin(a) * r, t.z + Math.cos(a) * r);
              } else this.setPath(t.x, t.z);
            }
            wantMove = true;
          }
        } else { this.path = []; wantMove = false; }
      }
      if (inRange) {
        const want = Math.atan2(t.x - this.x, t.z - this.z);
        if (this.air) {
          this.heading += clamp(angDiff(this.heading, want), -dt * 2.5, dt * 2.5);
          if (Math.abs(angDiff(this.heading, want)) < 0.2 && this.cd <= 0) this.shoot(t);
        } else if (this.vehicle) {
          this.turretA += clamp(angDiff(this.turretA, want), -dt * 2.2, dt * 2.2);
          if (Math.abs(angDiff(this.turretA, want)) < 0.12 && this.cd <= 0) this.shoot(t);
        } else if (!wantMove) {
          this.heading += clamp(angDiff(this.heading, want), -dt * 6, dt * 6);
          if (Math.abs(angDiff(this.heading, want)) < 0.3 && this.cd <= 0) this.shoot(t);
        }
      } else if (this.order === 'move' && this.kind === 'tank' && t) {
        if (distTo(t, this.x, this.z) > s.range + 3) this.target = null;
      }
    } else if (this.vehicle) {
      this.turretA += clamp(angDiff(this.turretA, this.heading), -dt * 1.5, dt * 1.5);
    }

    // déplacement
    this.moving = false;
    if (wantMove && this.path.length) {
      const [wx, wz] = this.path[0];
      const dx = wx - this.x, dz = wz - this.z, d = Math.hypot(dx, dz);
      const arrive = this.path.length === 1 ? 0.6 : 1.6;
      if (d < arrive) {
        this.path.shift();
        if (!this.path.length && (this.order === 'move' || this.order === 'amove')) { this.order = 'idle'; this.amove = null; }
      } else {
        const want = Math.atan2(dx, dz);
        const turn = this.air ? 2 : this.vehicle ? 2.4 : 9;
        const da = angDiff(this.heading, want);
        this.heading += clamp(da, -dt * turn, dt * turn);
        const align = this.vehicle ? Math.max(0, Math.cos(da)) : this.air ? 0.35 + 0.65 * Math.max(0, Math.cos(da)) : 1;
        const sp = s.speed * align * (this.hp < this.maxHp * 0.3 && this.vehicle ? 0.7 : 1);
        const nx = this.x + Math.sin(this.heading) * sp * dt, nz = this.z + Math.cos(this.heading) * sp * dt;
        const ox = this.x, oz = this.z;
        this.tryMove(nx, nz);
        this.moving = sp > 0.1;
        this.leaveTracks(Math.hypot(this.x - ox, this.z - oz));
      }
      // anti-blocage
      this.stuckT += dt;
      if (this.stuckT > 1.5) {
        if (Math.hypot(this.x - this.lastX, this.z - this.lastZ) < 0.4) {
          this.stucks++;
          if (this.stucks > 3) { this.path = []; if (this.order === 'move' || this.order === 'amove') { this.order = 'idle'; this.amove = null; } }
          else if (this.dest && (this.order === 'move' || this.order === 'amove')) this.setPath(this.dest[0], this.dest[1]);
        }
        this.stuckT = 0; this.lastX = this.x; this.lastZ = this.z;
      }
    }

    // altitude des hélicoptères
    if (this.air) {
      const T = G.terrain, want = Math.max(T.groundY(this.x, this.z), T.groundY(this.x + Math.sin(this.heading) * 8, this.z + Math.cos(this.heading) * 8)) + s.alt;
      this.y += clamp(want - this.y, -dt * 6, dt * 8);
      this.tilt += ((this.moving ? 0.22 : 0) - this.tilt) * Math.min(1, dt * 3);
    }
    // animation
    if (this.air) { /* rotors dans place() */ }
    else if (!this.vehicle) {
      const P = this.mesh.userData.parts;
      if (this.moving) {
        this.walk += dt * 11;
        P.legL.rotation.x = Math.sin(this.walk) * 0.7; P.legR.rotation.x = -Math.sin(this.walk) * 0.7;
      } else { P.legL.rotation.x *= 0.8; P.legR.rotation.x *= 0.8; }
    } else if (this.moving) {
      if (Math.random() < 0.15) dust(this.x - Math.sin(this.heading) * 2.5, G.terrain.height(this.x, this.z) + 0.3, this.z - Math.cos(this.heading) * 2.5, 0.7);
      if (this.kind === 'tank') G.terrain.trees.crush(this.x + Math.sin(this.heading) * 2.4, this.z + Math.cos(this.heading) * 2.4, 1.8);
    }
    if (this.vehicle && this.hp < this.maxHp * 0.35 && Math.random() < 0.12) smokePuff(this.x, G.terrain.height(this.x, this.z) + 2, this.z, 0.8, 0.1);
    this.place();
  }

  leaveTracks(d) {
    if (this.air || d <= 0) return;
    this.trackD += d;
    const step = this.vehicle ? 0.9 : 0.75;
    if (this.trackD < step) return;
    this.trackD = 0;
    const sx = Math.cos(this.heading), sz = -Math.sin(this.heading);   // vecteur latéral
    if (this.vehicle) {
      for (const side of [-1.25, 1.25]) addTrack(this.x + sx * side, this.z + sz * side, this.heading, 0.7, 1.35, this.kind === 'arty' ? 45 : 40);
    } else {
      this.foot = -(this.foot || 0.12);
      addTrack(this.x + sx * this.foot, this.z + sz * this.foot, this.heading, 0.22, 0.38, 16);
    }
  }

  tryMove(nx, nz) {
    const T = G.terrain;
    if (this.air) { this.x = clamp(nx, -T.half + 6, T.half - 6); this.z = clamp(nz, -T.half + 6, T.half - 6); return true; }
    const [i, j] = T.cellOf(nx, nz);
    if (T.walkable(i, j)) { this.x = nx; this.z = nz; return true; }
    // glisser le long de l'obstacle
    const [i2] = T.cellOf(nx, this.z), [, j2] = T.cellOf(this.x, nz);
    if (T.walkable(i2, T.cellOf(nx, this.z)[1])) { this.x = nx; return true; }
    if (T.walkable(T.cellOf(this.x, nz)[0], j2)) { this.z = nz; return true; }
    return false;
  }

  shoot(t) {
    const s = this.stats;
    this.cd = s.cd * rand(0.9, 1.15);
    const h = G.terrain.groundY(this.x, this.z);
    let mx, my, mz;
    if (this.air) {
      this.side = -(this.side || 1);
      mx = this.x + Math.sin(this.heading) * 1.5 + Math.cos(this.heading) * this.side * 1.4; mz = this.z + Math.cos(this.heading) * 1.5 - Math.sin(this.heading) * this.side * 1.4; my = this.y - 0.6;
    } else if (this.vehicle) {
      const L = this.kind === 'arty' ? 6.5 : 5;
      mx = this.x + Math.sin(this.turretA) * L; mz = this.z + Math.cos(this.turretA) * L; my = h + (this.kind === 'arty' ? 3.6 : 1.7);
    } else {
      mx = this.x + Math.sin(this.heading) * 0.9; mz = this.z + Math.cos(this.heading) * 0.9; my = h + 1.4;
    }
    fire(this, t, s, mx, my, mz);
  }

  takeDamage(dmg, src, cause, ix, iz) {
    if (this.dead) return;
    this.hp -= dmg;
    if (!this.vehicle && !this.air && cause === 'bullet') bloodSpray(this.x, G.terrain.height(this.x, this.z) + 1.3, this.z, 4, (this.x - ix) * 0.3, (this.z - iz) * 0.3);
    if (src && src.owner !== this.owner && !this.target && this.order !== 'move' && !src.dead) {
      if (distTo(src, this.x, this.z) <= this.stats.range + 12) { this.target = src; if (this.order === 'idle' || this.order === 'amove') { this.order = 'engage'; this.repath = 0; } }
    }
    if (this.hp <= 0) this.die(cause, ix, iz);
  }

  die(cause, ix, iz) {
    this.dead = true;
    G.selection.delete(this);
    this.ring.visible = false;
    const T = G.terrain, y = T.height(this.x, this.z);
    if (this.air) {
      // l'hélicoptère part en vrille et s'écrase
      explosion(this.x, this.y, this.z, 0.8);
      sfx('boom', this.x, this.z, 0.8);
      const char = mat(0x1d1b19);
      this.mesh.traverse(o => { if (o.isMesh) o.material = char; });
      const hx = Math.sin(this.heading) * 6, hz = Math.cos(this.heading) * 6;
      throwBody(this.mesh, hx, 2, hz, 0, { r: 0.6, life: 60, smoke: 0.8, spinY: 7, onLand: (o) => {
        const x = o.position.x, z = o.position.z;
        explosion(x, T.height(x, z) + 1, z, 1.6); sfx('boom', x, z, 1);
        T.crater(x, z, 3, 1); T.trees.blast(x, z, 6);
        addEmitter(x, T.height(x, z) + 1.2, z, 18, 'fire', 1.3);
        splashDamage(x, z, 5, 80, this, 'artillery');
      } });
      return;
    }
    if (this.vehicle) {
      explosion(this.x, y + 1, this.z, 1.3);
      sfx('boom', this.x, this.z, 1);
      const tur = this.mesh.userData.turret;
      const char = mat(0x1d1b19);
      this.mesh.traverse(o => { if (o.isMesh) o.material = char; });
      G.scene.attach(tur);
      throwBody(tur, rand(-4, 4), rand(12, 20), rand(-4, 4), 5, { r: 0.6, life: 50, smoke: 0.3 });
      throwBody(this.mesh, 0, 0, 0, 0, { r: 0, life: 50 });
      this.mesh.userData.hull && (this.mesh.userData.hull.position.y = -0.1);
      addEmitter(this.x, y + 1.6, this.z, 14, 'fire', 1.1);
      splashDamage(this.x, this.z, 3, 30, this, 'shell');
    } else {
      const P = this.mesh.userData.parts;
      const violent = cause === 'shell' || cause === 'artillery' || cause === 'rocket';
      sfx('scream', this.x, this.z, 0.5);
      if (violent && G.opts.gore) {
        // démembrement
        const dx = this.x - ix, dz = this.z - iz, dl = Math.hypot(dx, dz) + 0.3;
        for (const k of ['head', 'armL', 'armR', 'legL', 'legR', 'torso', 'gun']) {
          const p = P[k];
          if (k !== 'gun' && Math.random() < 0.15 && k !== 'torso') { p.visible = false; continue; }
          G.scene.attach(p);
          throwBody(p, dx / dl * rand(3, 9) + rand(-2, 2), rand(5, 13), dz / dl * rand(3, 9) + rand(-2, 2), 12, { r: 0.12, life: 40, bleed: k !== 'gun' });
        }
        bloodSpray(this.x, y + 1, this.z, 26);
        bloodDecal(this.x, this.z, 1.6);
        G.scene.remove(this.mesh);
      } else {
        // chute du corps
        this.mesh.rotation.x = -Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1);
        this.mesh.position.y = y + 0.25;
        throwBody(this.mesh, 0, 1, 0, 0, { r: 0.25, life: 30 });
        bloodDecal(this.x, this.z, 1.1);
        bloodSpray(this.x, y + 1, this.z, 8);
      }
    }
  }
}

// ===================== BÂTIMENTS =====================
export class Building {
  constructor(owner, type, x, z, built = true) {
    const st = BUILDINGS[type] || PROPS[type];
    this.id = G.nextId++; this.owner = owner; this.type = type; this.isBuilding = true; this.stats = st;
    const F = owner >= 0 ? FACTIONS[G.players[owner].faction] : null;
    const S = makeStructure(type, F);
    this.parts = S;
    this.w = S.info.w ? Math.ceil(S.info.w) + 1 : st.w; this.d = S.info.d ? Math.ceil(S.info.d) + 1 : st.d;
    this.x = x; this.z = z;
    this.maxHp = st.hp; this.hp = built ? st.hp : st.hp * 0.1;
    this.progress = built ? 1 : 0;
    this.queue = []; this.prod = 0;
    this.rally = [x, z + this.d / 2 + 7];
    this.cd = 0; this.turretA = 0; this.target = null; this.scan = 0;
    this.chunksLeft = S.chunks.slice();
    const T = G.terrain;
    // fondation : on aplanit légèrement la zone visuellement avec la hauteur moyenne
    this.y = Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([a, b]) => T.height(x + a * this.w / 2, z + b * this.d / 2)));
    S.group.position.set(x, this.y, z);
    if (type === 'barn') this.w += 5;
    if (type === 'plant') this.d += 6;
    const found = new G.THREE.Mesh(new G.THREE.BoxGeometry(this.w + 0.6, 3, this.d + 0.6), mat(PROPS[type] ? 0x4e4a44 : 0x4d4b47));
    found.position.y = -1.45; found.receiveShadow = true; S.group.add(found);
    this.ring = makeRing(Math.max(this.w, this.d) * 0.75, 0x5dff6a); this.ring.visible = false; this.ring.position.y = 0.2;
    S.group.add(this.ring);
    G.scene.add(S.group);
    T.mark(x, z, this.w, this.d, 1);
    if (S.info.smoke) for (const [sx, sy, sz] of S.info.smoke) addEmitter(x + sx, this.y + sy, z + sz, 1e9, 'smoke', 1.6);
    if (type === 'derrick') { const o = G.oil.find(o => Math.hypot(o.x - x, o.z - z) < 4); if (o) { o.taken = this; this.oil = o; } }
    this.setBuildScale();
    if (owner >= 0) G.buildings.push(this); else G.props.push(this);
  }
  get name() { return this.stats.name; }
  setBuildScale() {
    const g = this.parts.group;
    g.scale.y = 0.08 + 0.92 * this.progress;
  }
  queueUnit(kind) {
    const P = G.players[this.owner], st = unitStats(kind, P.faction);
    if (P.money < st.cost || this.queue.length >= 8) return false;
    P.money -= st.cost; this.queue.push(kind); return true;
  }
  update(dt) {
    if (this.progress < 1) {
      const rate = 1 / this.stats.time;
      this.progress = Math.min(1, this.progress + rate * dt);
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.9 * rate * dt);
      this.setBuildScale();
      if (Math.random() < 0.3) dust(this.x + rand(-this.w / 2, this.w / 2), this.y + 0.5, this.z + rand(-this.d / 2, this.d / 2), 0.8);
      if (this.progress >= 1 && this.owner === G.me) sfx('done', this.x, this.z, 0.6);
      return;
    }
    if (this.queue.length) {
      const kind = this.queue[0], st = unitStats(kind, G.players[this.owner].faction);
      this.prod += dt * (G.players[this.owner].prodMul || 1);
      if (this.prod >= st.time) {
        this.prod = 0; this.queue.shift();
        const air = st.armor === 'air';
        const u = new Unit(this.owner, kind, this.x + rand(-1.5, 1.5), air ? this.z : this.z + this.d / 2 + 2.2);
        u.heading = 0;
        const [rx, rz] = this.rally;
        u.moveTo(rx + rand(-3, 3), rz + rand(-3, 3));
        if (this.owner === G.me) sfx('ready', this.x, this.z, 0.5);
      }
    }
    if (this.type === 'derrick' && this.parts.info.pump?.parent === this.parts.group) this.parts.info.pump.rotation.x = Math.sin(G.time * 2) * 0.25;
    if (this.type === 'turret') this.updateTurret(dt);
    if (this.hp < this.maxHp * 0.45 && Math.random() < 0.2 * (1 - this.hp / this.maxHp)) {
      const px = this.x + rand(-this.w / 3, this.w / 3), pz = this.z + rand(-this.d / 3, this.d / 3);
      if (Math.random() < 0.5) fireBurst(px, this.y + this.stats.h * 0.7, pz, 1.2); else smokePuff(px, this.y + this.stats.h, pz, 1.4, 0.12);
    }
  }
  updateTurret(dt) {
    const s = this.stats, top = this.parts.info.top;
    if (!top || top.parent !== this.parts.group) return;
    this.cd -= dt; this.scan -= dt;
    if (this.target && (this.target.dead || distTo(this.target, this.x, this.z) > s.range)) this.target = null;
    if (!this.target && this.scan <= 0) {
      this.scan = 0.5;
      let bd = s.range;
      for (const u of G.units) if (u.owner !== this.owner && !u.dead && canHit(this, u)) { const d = distTo(u, this.x, this.z); if (d < bd) { bd = d; this.target = u; } }
    }
    if (this.target) {
      const want = Math.atan2(this.target.x - this.x, this.target.z - this.z);
      this.turretA += clamp(angDiff(this.turretA, want), -dt * 2.5, dt * 2.5);
      top.rotation.y = this.turretA;
      if (Math.abs(angDiff(this.turretA, want)) < 0.1 && this.cd <= 0) {
        this.cd = s.cd;
        fire(this, this.target, { ...s, weapon: 'shell' }, this.x + Math.sin(this.turretA) * 3.6, this.y + 1.8, this.z + Math.cos(this.turretA) * 3.6);
      }
    }
  }

  // Détache des morceaux de façade proches du point d'impact
  breakChunks(n, ix, iz, force = 6) {
    const V = new G.THREE.Vector3();
    const list = this.chunksLeft;
    list.sort((a, b) => a.getWorldPosition(V).distanceToSquared({ x: ix, y: this.y + 3, z: iz }) - b.getWorldPosition(V).distanceToSquared({ x: ix, y: this.y + 3, z: iz }));
    for (let k = 0; k < n && list.length; k++) {
      const c = list.shift();
      G.scene.attach(c);
      const dx = c.position.x - this.x, dz = c.position.z - this.z, dl = Math.hypot(dx, dz) + 0.1;
      const out = force * rand(0.4, 1.1);
      throwBody(c, dx / dl * out, rand(1, 4) + force * 0.3, dz / dl * out, 3, { r: 0.2, life: 150 });
      if (Math.random() < 0.4) dust(c.position.x, c.position.y, c.position.z, 1.5);
    }
  }

  takeDamage(dmg, src, cause, ix = this.x, iz = this.z) {
    if (this.dead) return;
    this.hp -= dmg;
    const total = this.parts.chunks.length;
    const want = Math.floor((1 - Math.max(0, this.hp) / this.maxHp) * total * 0.55);
    const gone = total - this.chunksLeft.length;
    if (want > gone) this.breakChunks(want - gone, ix, iz, cause === 'artillery' ? 9 : 6);
    if (this.hp <= 0) this.destroy(ix, iz);
  }

  destroy(ix, iz) {
    this.dead = true;
    G.selection.delete(this);
    this.ring.visible = false;
    sfx('collapse', this.x, this.z, 1);
    explosion(this.x, this.y + 2, this.z, 1.8);
    for (let k = 0; k < 3; k++) setTimeout(() => explosion(this.x + rand(-this.w / 3, this.w / 3), this.y + rand(1, 4), this.z + rand(-this.d / 3, this.d / 3), 1), 150 + k * 220);
    this.breakChunks(this.chunksLeft.length, ix, iz, 7);
    const g = this.parts.group;
    const core = this.parts.core;
    // ruines : le noyau s'affaisse en tas de gravats
    if (core) { core.material = mat(0x2f2b28); core.scale.y = 0.18; core.position.y = this.stats.h * 0.08; }
    g.scale.y = 1;
    for (let k = 0; k < Math.round(this.w * this.d / 10); k++) {
      const r = new G.THREE.Mesh(new G.THREE.BoxGeometry(rand(0.6, 1.8), rand(0.3, 1), rand(0.6, 1.8)), mat([0x6d6a66, 0x55524e, 0x7a6f62][k % 3]));
      r.position.set(rand(-this.w / 2, this.w / 2), rand(0.2, 1.2), rand(-this.d / 2, this.d / 2)); r.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      r.castShadow = true; g.add(r);
    }
    addEmitter(this.x, this.y + 1, this.z, 25, 'fire', 1.6);
    addEmitter(this.x + 2, this.y + 2, this.z - 1, 40, 'smoke', 2);
    G.terrain.mark(this.x, this.z, this.w, this.d, -1);
    if (this.oil) this.oil.taken = null;
    this.queue = [];
  }
}

export function hpFrac(e) { return Math.max(0, e.hp) / e.maxHp; }
