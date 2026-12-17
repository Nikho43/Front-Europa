// Unités et bâtiments : déplacement (sol, air, mer), combat, missions spéciales, blessés, production, destruction.
import { G, rand, clamp, hostile, allied } from './state.js';
import { BUILDINGS, UNITS, CAP_OF, PROPS, VS, unitStats } from './config.js';
import { realUnit, realSoldier } from './gltf.js';
import { makeSoldier, makeVehicle, makeHeli, makeJet, makeDrone, makeShip, makeStructure, makeRing, mat } from './models.js';
import { requestPath } from './pathfinding.js';
import { blastDecor } from './decor.js';
import { fire, splashDamage, intercept, JAMMABLE } from './combat.js';
import { explosion, throwBody, bloodDecal, bloodSpray, addEmitter, smokePuff, dust, fireBurst, addTrack, waterSplash } from './effects.js';
import { sfx } from './audio.js';

const TAU = Math.PI * 2;
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const say = (owner, msg) => { if (owner === G.me) G.log?.(msg); };
export const teamOf = o => (o >= 0 ? G.players[o].team : -1);

export function distTo(e, x, z) {
  if (e.isBuilding) {
    const dx = Math.max(Math.abs(x - e.x) - e.w / 2, 0), dz = Math.max(Math.abs(z - e.z) - e.d / 2, 0);
    return Math.hypot(dx, dz);
  }
  return Math.max(0, Math.hypot(e.x - x, e.z - z) - e.stats.radius);
}
export const armorOf = e => (e.isBuilding ? 'bld' : e.stats.armor);
export function canHit(src, t, vs = src.stats.vs) { return (vs?.[armorOf(t)] ?? 1) > 0; }
// hauteur visée sur une cible
export function aimY(t) {
  if (t.isBuilding) return t.y + Math.min(3, t.stats.h * 0.5);
  if (t.air) return t.y - 0.5;
  if (t.naval) return G.terrain.waterLevel + (t.sub ? -0.5 : 1.2);
  return G.terrain.groundY(t.x, t.z) + (t.vehicle ? 1.3 : t.downed ? 0.3 : 1.1);
}
// Une entité furtive n'est visible que si un détecteur adverse la repère (ou si elle vient de tirer).
export function visibleTo(e, owner) {
  if (allied(e.owner, owner)) return true;
  const st = e.stats;
  if (!(st.stealth || st.mines)) return true;
  if (e.revealT > G.time) return true;
  return !!(e.det & (1 << teamOf(owner)));
}
const targetable = (e, owner) => !e.dead && !e.inside && !e.downed && visibleTo(e, owner);

// ===================== UNITÉS =====================
// couleur d'appartenance vue par le joueur : vert = moi, bleu = allié, rouge = ennemi
export const REL_COLORS = { me: 0x46e05a, ally: 0x3d9cff, enemy: 0xff3328, neutral: 0xbbbbbb };
export function relOf(owner) { return owner === G.me ? 'me' : owner < 0 ? 'neutral' : allied(owner, G.me) ? 'ally' : 'enemy'; }
const tagMats = {};
function teamTag(owner, radius) {
  const THREE = G.THREE, rel = relOf(owner);
  const m = tagMats[rel] || (tagMats[rel] = [
    new THREE.MeshBasicMaterial({ color: REL_COLORS[rel], transparent: true, opacity: 0.28, depthWrite: false }),
    new THREE.MeshBasicMaterial({ color: REL_COLORS[rel], transparent: true, opacity: 0.85, depthWrite: false })]);
  const g = new THREE.Group();
  const r = Math.max(0.7, radius + 0.15);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 20), m[0]);
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.82, r, 24), m[1]);
  for (const o of [disc, ring]) { o.rotation.x = -Math.PI / 2; o.userData.tag = true; o.renderOrder = 1; g.add(o); }
  g.position.y = 0.08; g.userData.tag = true;
  return g;
}

export class Unit {
  constructor(owner, kind, x, z) {
    const P = G.players[owner], F = P.F;
    this.id = G.nextId++; this.owner = owner; this.kind = kind; this.isUnit = true;
    const s = this.stats = unitStats(kind, P.faction, P);
    this.hp = this.maxHp = s.hp;
    this.x = x; this.z = z; this.heading = rand(0, TAU); this.turretA = this.heading;
    this.inf = s.armor === 'inf'; this.vehicle = s.armor === 'veh';
    this.plane = !!s.plane; this.air = s.armor === 'air'; this.naval = !!s.naval; this.sub = s.armor === 'sub';
    this.layer = this.plane ? 3 : this.air ? 2 : this.naval ? 1 : 0;
    const proc = () => s.model === 'soldier' ? makeSoldier(F, kind, s.gear)
      : s.model === 'heli' ? makeHeli(F, P.faction, s)
      : s.model === 'jet' ? makeJet(F, s)
      : s.model === 'drone' || s.model === 'loiter' ? makeDrone(F, s)
      : s.model === 'ship' || s.model === 'sub' ? makeShip(F, s)
      : makeVehicle(F, kind, s);
    this.mesh = (s.model === 'soldier' ? realSoldier(P.faction, kind) : realUnit(P.faction, kind, proc)) || proc();
    const T = G.terrain;
    this.y = this.naval ? T.waterLevel : T.groundY(x, z) + (this.air ? 2 : 0);
    this.tilt = 0; this.bank = 0; this.trackD = 0; this.rate = 1;
    this.ring = makeRing(s.radius + 0.4, 0x5dff6a); this.ring.visible = false; this.ring.position.y = 0.12;
    this.mesh.add(this.ring);
    this.tag = teamTag(this.owner, s.radius); this.mesh.add(this.tag);   // pastille d'appartenance permanente
    if (this.air) this.mesh.rotation.order = 'YXZ';
    G.scene.add(this.mesh);
    this.path = []; this.target = null; this.order = 'idle'; this.cd = rand(0, 1);
    this.scan = rand(0, 0.5); this.repath = 0; this.walk = 0; this.moving = false;
    this.stuckT = 0; this.lastX = x; this.lastZ = z; this.stucks = 0; this.dest = null;
    this.cargo = s.transport ? [] : null;
    this.ammo = s.ammo || 0;
    this.aux = (s.aux || []).map(a => ({ ...a, vs: VS[a.weapon], cdT: rand(0, 2), t: null }));
    this.det = 0; this.revealT = 0;
    // carburant : véhicules et hélicoptères / drones (les avions rentrent déjà réarmer)
    this.fuel = this.vehicle || (this.air && !this.plane) ? 1 : null;
    this.place();
    G.units.push(this);
  }
  get name() { return this.stats.name; }

  place() {
    const T = G.terrain, ud = this.mesh.userData;
    if (this.tag && !this.air && !this.naval) this.tag.position.y = Math.max(0.08, T.waterLevel + 0.12 - this.y);   // pastille visible même dans un gué
    if (this.air) {
      const bob = this.plane || this.landed ? 0 : Math.sin(G.time * 1.7 + this.id) * 0.25;
      this.mesh.position.set(this.x, this.y + bob, this.z);
      this.mesh.rotation.set(this.tilt, this.heading, this.bank);
      if (ud.rotors) ud.rotors.forEach((m, k) => (m.rotation.y += (k % 2 ? -0.9 : 0.9)));
      if (ud.tail) ud.tail.rotation.x += 1.2;
      if (ud.props) ud.props.forEach(p => (p.rotation.z += 1.3));
      if (ud.flame) ud.flame.scale.setScalar(this.landed ? 0.01 : 0.8 + Math.random() * 0.4);
      return;
    }
    if (this.naval) {
      const sink = this.sub ? (this.moving ? -1.25 : -0.95) : 0;
      this.mesh.position.set(this.x, T.waterLevel + sink + Math.sin(G.time * 1.3 + this.id) * 0.08, this.z);
      this.mesh.rotation.set(Math.sin(G.time * 0.9 + this.id) * 0.025, this.heading, Math.sin(G.time * 1.1 + this.id) * 0.035);
      if (ud.turret) ud.turret.rotation.y = this.turretA - this.heading;
      if (ud.radar) ud.radar.rotation.y += 0.05;
      if (this.moving && Math.random() < 0.3) smokePuff(this.x - Math.sin(this.heading) * this.stats.len * 0.4, T.waterLevel + 0.2, this.z - Math.cos(this.heading) * this.stats.len * 0.4, 0.8, 0.85);
      return;
    }
    const y = T.groundY(this.x, this.z);
    this.mesh.position.set(this.x, y + (this.downed ? 0.25 : 0) + (this.dropY || 0), this.z);
    this.mesh.rotation.set(this.downed && !ud.anim ? -Math.PI / 2 : 0, this.heading, 0);
    if (this.vehicle) {
      const f = 2, sx = Math.sin(this.heading), cz = Math.cos(this.heading);
      const pitch = Math.atan2(T.groundY(this.x + sx * f, this.z + cz * f) - T.groundY(this.x - sx * f, this.z - cz * f), 2 * f);
      const roll = Math.atan2(T.groundY(this.x + cz * 1.5, this.z - sx * 1.5) - T.groundY(this.x - cz * 1.5, this.z + sx * 1.5), 3);
      this.mesh.rotation.order = 'YXZ';
      this.mesh.rotation.x = -pitch; this.mesh.rotation.z = roll;
      if (ud.turret) ud.turret.rotation.y = this.turretA - this.heading;
    }
  }
  setPath(x, z) {
    if (this.air) { this.path = [[x, z]]; return; }
    requestPath(this, x, z);
  }
  clearMission() { this.goal = null; this.phase = null; if (this.dragging) { this.dragging.dragger = null; this.dragging = null; } }
  moveTo(x, z, keepTarget = false) {
    if (this.downed || (this.grounded && this.fuel < 0.98)) return;
    if (!keepTarget) this.fuelHome = null;
    this.path = [];
    this.setPath(x, z);
    this.dest = [x, z];
    if (!keepTarget) { this.target = null; this.order = 'move'; this.amove = null; this.patrol = null; this.clearMission(); }
    this.stucks = 0;
    if (this.plane) this.rtb = false;
  }
  amoveTo(x, z) { this.moveTo(x, z); this.order = 'amove'; this.amove = [x, z]; }
  attack(t) {
    if (this.downed) return;
    if (!canHit(this, t)) { this.moveTo(t.x, t.z); return; }
    this.clearMission();
    this.amove = null; this.target = t; this.order = 'attack'; this.path = []; this.repath = 0;
  }
  // missions : board, repair, capture, infiltrate, c4, rescue
  mission(order, goal) {
    if (this.downed) return;
    this.clearMission();
    this.order = order; this.goal = goal; this.target = null; this.amove = null; this.repath = 0; this.path = [];
  }
  stop() { this.path = []; this.target = null; this.order = 'idle'; this.amove = null; this.patrol = null; this.clearMission(); }
  setPatrol(x, z) { this.hold = false; this.amoveTo(x, z); this.patrol = { a: [this.x, this.z], b: [x, z], to: 'b' }; }

  findTarget(radius, vs = this.stats.vs, x = this.x, z = this.z) {
    let best = null, bd = radius;
    for (const u of G.units) if (hostile(this.owner, u.owner) && targetable(u, this.owner) && canHit(this, u, vs)) {
      const d = distTo(u, x, z); if (d < bd) { bd = d; best = u; }
    }
    if (!best && (vs.bld ?? 1) > 0) for (const b of G.buildings) if (hostile(this.owner, b.owner) && !b.dead && !b.stats.obstacle && visibleTo(b, this.owner)) {
      const d = distTo(b, x, z); if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  update(dt) {
    if (this.patrol && this.order === 'idle' && !this.target && !this.path.length && !this.pathPending) {   // patrouille : aller-retour
      const P = this.patrol; P.to = P.to === 'a' ? 'b' : 'a'; const q = P[P.to];
      this.amoveTo(q[0], q[1]); this.patrol = P;
    }
    if (this.evictTo) {   // sort de l'emprise d'un chantier, sans tenir compte des cases bloquées
      const [ex, ez] = this.evictTo, dx = ex - this.x, dz = ez - this.z, d = Math.hypot(dx, dz), st = Math.max(6, this.stats.speed * 1.5) * dt;
      if (d <= st || this.plane) { this.x = ex; this.z = ez; this.evictTo = null; if (this.path.length || this.dest) { const q = this.dest; this.path = []; if (q && !this.downed) this.setPath(q[0], q[1]); } }
      else { this.x += dx / d * st; this.z += dz / d * st; if (!this.downed) { this.heading = Math.atan2(dx, dz); this.moving = true; } }
      this.place(); if (this.evictTo) return;
    }
    if (this.plane) { this.updatePlane(dt); return; }
    if (this.dropY > 0) {   // parachutiste en descente
      this.dropY -= dt * 5;
      if (this.dropY <= 0) { this.dropY = 0; this.mesh.remove(this.chute); }
      this.place(); return;
    }
    const s = this.stats;
    if (this.air && this.fuel !== null && this.updateFuelAir(dt)) return;
    const jammed = this.jamT > G.time;
    this.cd -= dt * this.rate;
    if (this.target && (this.target.dead || this.target.inside || this.target.downed || !visibleTo(this.target, this.owner))) this.target = null;
    if (!this.target && (this.order === 'attack' || this.order === 'engage')) {
      if (this.amove) { this.setPath(this.amove[0], this.amove[1]); this.order = 'amove'; }
      else { this.order = 'idle'; this.path = []; }
    }
    if (this.aux.length && !jammed) this.updateAux(dt);
    let wantMove = this.path.length > 0;
    let missionMove = false;
    if (this.goal) missionMove = this.updateMission(dt);
    if (this.dead) return;

    // acquisition automatique
    this.scan -= dt;
    if (this.scan <= 0 && s.weapon !== 'none') {
      this.scan = 0.4;
      if (!this.target && !this.goal && (this.order === 'idle' || this.order === 'amove' || (this.order === 'move' && (this.vehicle || this.naval) && !this.cargo))) {
        const idle = this.order === 'idle';
        // au repos : tout ennemi qui entre dans le champ de vision est engagé (bâtiments seulement à portée)
        const t = idle ? (this.findTarget(Math.max(s.range + 5, s.sight), { ...s.vs, bld: 0 }) || this.findTarget(s.range + 5))
                       : this.findTarget(s.range + (this.order === 'move' ? 0 : 5));
        if (t) {
          this.target = t;
          if (idle && !this.air) this.amove = [this.x, this.z];   // garde : revient à son poste après le combat
          if (this.order !== 'move') { this.order = 'engage'; this.repath = 0; }
          if (idle && t.isUnit) callHelp(this, t);   // le reste du groupe au repos suit
        }
      }
    }

    const t = this.target;
    let inRange = false;
    if (t && !this.goal) {
      const d = distTo(t, this.x, this.z);
      inRange = d <= s.range && (!s.minRange || d >= s.minRange);
      if (this.order === 'attack' || this.order === 'engage') {
        if (!inRange) {
          if (this.order === 'engage' && (this.hold || d > (this.amove ? Math.max(s.range + 25, s.sight + 8) : s.range + 10))) { this.target = null; }
          else {
            this.repath -= dt;
            if ((this.repath <= 0 || !this.path.length) && !this.pathPending) {
              this.repath = this.air ? 0.3 : 1.5;
              if (s.minRange && d < s.minRange) {
                const a = Math.atan2(this.x - t.x, this.z - t.z);
                this.setPath(this.x + Math.sin(a) * 12, this.z + Math.cos(a) * 12);
              } else if (this.air && !s.kamikaze) {
                const a = Math.atan2(this.x - t.x, this.z - t.z), r = s.range * 0.8;
                this.setPath(t.x + Math.sin(a) * r, t.z + Math.cos(a) * r);
              } else this.setPath(t.x, t.z);
            }
            wantMove = true;
          }
        } else { this.path = []; wantMove = false; }
      }
      if (inRange && !jammed) {
        const want = Math.atan2(t.x - this.x, t.z - this.z);
        if (s.kamikaze) { this.kamikaze(t); return; }
        if (this.air) {
          this.heading += clamp(angDiff(this.heading, want), -dt * 2.5, dt * 2.5);
          if (Math.abs(angDiff(this.heading, want)) < 0.2 && this.cd <= 0) this.shoot(t);
        } else if (this.vehicle || this.naval) {
          this.turretA += clamp(angDiff(this.turretA, want), -dt * 2.2, dt * 2.2);
          if (Math.abs(angDiff(this.turretA, want)) < 0.12 && this.cd <= 0) this.shoot(t);
        } else if (!wantMove) {
          this.heading += clamp(angDiff(this.heading, want), -dt * 6, dt * 6);
          if (Math.abs(angDiff(this.heading, want)) < 0.3 && this.cd <= 0) this.shoot(t);
        }
      } else if (this.order === 'move' && t && distTo(t, this.x, this.z) > s.range + 3) this.target = null;
    } else if (this.vehicle || this.naval) {
      this.turretA += clamp(angDiff(this.turretA, this.heading), -dt * 1.5, dt * 1.5);
    }
    if (missionMove) wantMove = true;

    // déplacement
    this.moving = false;
    if (wantMove && this.path.length) {
      const [wx, wz] = this.path[0];
      const dx = wx - this.x, dz = wz - this.z, d = Math.hypot(dx, dz);
      const arrive = this.path.length === 1 ? (this.naval ? 2 : 0.6) : (this.naval ? 4 : 1.6);
      if (d < arrive) {
        this.path.shift();
        if (!this.path.length && (this.order === 'move' || this.order === 'amove')) { this.order = 'idle'; this.amove = null; }
      } else {
        const want = Math.atan2(dx, dz);
        const turn = this.air ? 2 : this.naval ? 0.9 : this.vehicle ? 2.4 : 9;
        const da = angDiff(this.heading, want);
        this.heading += clamp(da, -dt * turn, dt * turn);
        const align = this.vehicle || this.naval ? Math.max(this.naval ? 0.25 : 0, Math.cos(da)) : this.air ? 0.35 + 0.65 * Math.max(0, Math.cos(da)) : 1;
        const slow = (this.hp < this.maxHp * 0.3 && this.vehicle ? 0.7 : 1) * (this.dragging ? 0.45 : 1) * (this.fuel !== null && this.fuel <= 0 ? 0.15 : 1);
        const sp = s.speed * align * slow;
        const ox = this.x, oz = this.z;
        this.tryMove(this.x + Math.sin(this.heading) * sp * dt, this.z + Math.cos(this.heading) * sp * dt);
        this.moving = sp > 0.1;
        if (this.vehicle && this.fuel > 0) this.fuel = Math.max(0, this.fuel - dt / (s.fuelTime || 150));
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

    // altitude (hélicoptères, drones)
    if (this.air) {
      const T = G.terrain, want = Math.max(T.groundY(this.x, this.z), T.groundY(this.x + Math.sin(this.heading) * 8, this.z + Math.cos(this.heading) * 8)) + s.alt;
      this.y += clamp(want - this.y, -dt * 6, dt * 8);
      this.tilt += ((this.moving ? 0.22 : 0) - this.tilt) * Math.min(1, dt * 3);
      if (s.drone && !this.moving && !this.path.length) this.heading += dt * 0.5;   // les drones tournent en rond
    }
    // animation
    if (this.inf) {
      const P = this.mesh.userData.parts, an = this.mesh.userData.anim;
      if (an) an.set(this.moving ? 'run' : this.target && !this.target.dead && this.order !== 'move' ? 'fire' : 'idle');
      if (this.moving) {
        this.walk += dt * 11;
        P.legL.rotation.x = Math.sin(this.walk) * 0.7; P.legR.rotation.x = -Math.sin(this.walk) * 0.7;
      } else { P.legL.rotation.x *= 0.8; P.legR.rotation.x *= 0.8; }
      if (this.dragging) { P.armL.rotation.x = P.armR.rotation.x = -2.6; }
      else { P.armL.rotation.x = -1.1; P.armR.rotation.x = -0.9; }
    } else if (this.vehicle && this.moving) {
      if (Math.random() < 0.15) dust(this.x - Math.sin(this.heading) * 2.5, G.terrain.height(this.x, this.z) + 0.3, this.z - Math.cos(this.heading) * 2.5, 0.7);
      if (s.model === 'tracked') G.terrain.trees.crush(this.x + Math.sin(this.heading) * 2.4, this.z + Math.cos(this.heading) * 2.4, 1.8);
    }
    if (this.mesh.userData.turret?.userData.radar) this.mesh.userData.turret.userData.radar.rotation.y += dt * 3;
    if ((this.vehicle || this.naval) && this.hp < this.maxHp * 0.35 && Math.random() < 0.12) smokePuff(this.x, (this.naval ? G.terrain.waterLevel : G.terrain.height(this.x, this.z)) + 2, this.z, 0.8, 0.1);
    this.place();
  }

  // Hélicoptères et drones : le réservoir se vide en vol ; ils rentrent se poser pour refaire le plein.
  // Renvoie true quand l'appareil est posé (rien d'autre à faire).
  updateFuelAir(dt) {
    const T = G.terrain;
    if (this.grounded) {
      const gy = T.groundY(this.x, this.z) + 0.6;
      this.y += Math.max(gy - this.y, -dt * 5); this.tilt *= 0.9;
      if (this.fuel >= 0.98) { this.grounded = false; this.fuelHome = null; this.order = 'idle'; }
      this.place(); return true;
    }
    this.fuel = Math.max(0, this.fuel - dt / (this.stats.fuelTime || (this.stats.drone ? 240 : 180)));
    if (this.fuel <= 0) {   // atterrissage forcé : il attend un camion ravitailleur
      this.grounded = true; this.path = []; this.target = null; this.order = 'idle';
      say(this.owner, `${this.name} à court de carburant : atterrissage forcé`);
      return true;
    }
    if (this.fuelHome) {
      if (this.fuelHome.dead) this.fuelHome = null;
      else if (Math.hypot(this.fuelHome.x - this.x, this.fuelHome.z - this.z) < 7) { this.grounded = true; this.path = []; this.target = null; return true; }
      else if (!this.path.length) this.path = [[this.fuelHome.x + rand(-3, 3), this.fuelHome.z + rand(-3, 3)]];
    } else if (this.fuel < 0.2 && !this.fuelAsked) {
      this.fuelAsked = true;
      let best = null, bd = 1e9;
      for (const b of G.buildings) if (allied(b.owner, this.owner) && REFUEL[b.type] && b.progress >= 1 && !b.dead) { const d = Math.hypot(b.x - this.x, b.z - this.z); if (d < bd) { bd = d; best = b; } }
      if (best) { this.fuelHome = best; this.target = null; this.order = 'move'; this.amove = null; this.path = [[best.x, best.z]]; say(this.owner, `${this.name} : carburant bas, retour au ravitaillement`); }
    }
    if (this.fuel > 0.5) this.fuelAsked = false;
    return false;
  }

  // Armes secondaires (navires) : visent seules ce qui passe à portée
  updateAux(dt) {
    for (const a of this.aux) {
      a.cdT -= dt * this.rate;
      if (a.cdT > 0) continue;
      if (!a.t || !targetable(a.t, this.owner) || distTo(a.t, this.x, this.z) > a.range) a.t = this.findTarget(a.range, a.vs);
      if (!a.t) { a.cdT = 0.5; continue; }
      a.cdT = a.cd * rand(0.9, 1.1);
      const L = this.stats.len || 4, ang = Math.atan2(a.t.x - this.x, a.t.z - this.z);
      fire(this, a.t, a, this.x + Math.sin(ang) * L * 0.2, G.terrain.waterLevel + 2.5, this.z + Math.cos(ang) * L * 0.2);
    }
  }

  // Missions spéciales. Renvoie true si l'unité doit avancer sur son chemin.
  updateMission(dt) {
    const g = this.goal, o = this.order;
    if (!g || g.dead || (o === 'rescue' && !g.downed) || (o === 'board' && (g.cargo.length >= g.stats.transport || !allied(g.owner, this.owner)))) {
      if (o === 'rescue' && g && !g.dead && g.downed) g.rescuer = null;
      this.clearMission(); this.order = 'idle'; this.path = [];
      return false;
    }
    // Secours : rejoindre le blessé, le tirer à l'abri, le soigner
    if (o === 'rescue') {
      if (this.phase === 'drag') {
        if (!this.path.length && !this.pathPending) { this.phase = 'treat'; this.treatT = 5; g.dragger = null; this.dragging = null; }
        return true;
      }
      if (this.phase === 'treat') {
        this.treatT -= dt;
        this.heading = Math.atan2(g.x - this.x, g.z - this.z);
        if (Math.random() < 0.05) bloodSpray(g.x, G.terrain.groundY(g.x, g.z) + 0.4, g.z, 1);
        if (this.treatT <= 0) {
          const P = G.players[g.owner];
          g.revive(this.stats.heal ? 0.6 : P.tech.has('medevac') ? 0.5 : 0.35);
          this.clearMission(); this.order = 'idle';
        }
        return false;
      }
      if (Math.hypot(g.x - this.x, g.z - this.z) < 1.4) {
        this.path = [];
        if (this.stats.heal) { this.phase = 'treat'; this.treatT = 3.5; return false; }
        // le traîner vers l'arrière, en direction de la base
        const hq = G.buildings.filter(b => b.owner === this.owner).sort((a, b) => Math.hypot(a.x - this.x, a.z - this.z) - Math.hypot(b.x - this.x, b.z - this.z))[0];
        const a = hq ? Math.atan2(hq.x - this.x, hq.z - this.z) : this.heading + Math.PI;
        this.phase = 'drag'; this.dragging = g; g.dragger = this;
        this.setPath(this.x + Math.sin(a) * 13, this.z + Math.cos(a) * 13);
        return true;
      }
      this.followGoal(dt, g.x, g.z);
      return true;
    }
    const reach = o === 'board' ? g.stats.radius + (g.air ? 9 : g.naval ? 12 : 3) : 3;
    const d = g.isBuilding ? distTo(g, this.x, this.z) : Math.hypot(g.x - this.x, g.z - this.z);
    if (d > reach) { this.followGoal(dt, g.x, g.z); return true; }
    this.path = [];
    if (o === 'board') { g.load(this); return false; }
    if (o === 'repair') {
      g.hp = Math.min(g.maxHp, g.hp + 35 * dt);
      if (Math.random() < 0.2) fireBurst(this.x + Math.sin(this.heading) * 0.8, G.terrain.groundY(this.x, this.z) + 1, this.z + Math.cos(this.heading) * 0.8, 0.2);
      if (g.hp >= g.maxHp) { this.clearMission(); this.order = 'idle'; }
      return false;
    }
    if (o === 'capture' || o === 'infiltrate') {
      this.actT = (this.actT || 0) + dt;
      if (this.actT < 2.5) return false;
      if (o === 'capture') g.capture(this.owner, this); else g.infiltrate(this);
      this.vanish();
      return false;
    }
    if (o === 'c4') {
      this.actT = (this.actT || 0) + dt;
      if (this.actT < 1.5) return false;
      G.c4.push({ b: g, t: G.time + 5, owner: this.owner, x: this.x, z: this.z });
      say(this.owner, 'C4 posé : explosion dans 5 secondes');
      this.clearMission(); this.order = 'idle'; this.actT = 0;
      const a = Math.atan2(this.x - g.x, this.z - g.z);
      this.moveTo(this.x + Math.sin(a) * 14, this.z + Math.cos(a) * 14);
      return true;
    }
    return false;
  }
  followGoal(dt, x, z) {
    this.repath -= dt;
    if ((this.repath <= 0 || !this.path.length) && !this.pathPending) { this.repath = 1.2; this.setPath(x, z); }
  }
  // disparaît sans mourir (entre dans un bâtiment, un véhicule)
  vanish() {
    this.dead = true; G.selection.delete(this); this.ring.visible = false; if (this.tag) this.tag.visible = false;
    G.scene.remove(this.mesh);
  }

  // ---------- Transport ----------
  load(u) {
    if (!this.cargo || this.cargo.length >= this.stats.transport || u.dead) return false;
    u.clearMission(); u.order = 'idle'; u.path = []; u.target = null;
    u.inside = this; u.mesh.visible = false; G.selection.delete(u); u.ring.visible = false;
    const i = G.units.indexOf(u); if (i >= 0) G.units.splice(i, 1);
    this.cargo.push(u);
    if (u.owner === G.me) sfx('click', this.x, this.z, 0.4);
    return true;
  }
  unload() {
    if (!this.cargo?.length) return 0;
    const T = G.terrain;
    let n = 0;
    for (const u of this.cargo.slice()) {
      let spot = null;
      for (let r = this.naval ? 4 : 3; r < (this.naval ? 22 : 12) && !spot; r += 1.5) for (let k = 0; k < 10; k++) {
        const a = rand(0, TAU), x = this.x + Math.sin(a) * r, z = this.z + Math.cos(a) * r;
        if (T.walkable(...T.cellOf(x, z))) { spot = [x, z]; break; }
      }
      if (!spot) continue;
      this.cargo.splice(this.cargo.indexOf(u), 1);
      u.inside = null; u.x = spot[0]; u.z = spot[1]; u.mesh.visible = true; u.order = 'idle';
      u.place(); G.units.push(u); n++;
    }
    if (n && this.owner === G.me) sfx('ready', this.x, this.z, 0.4);
    return n;
  }

  // ---------- Kamikaze (munition rôdeuse, drone naval) ----------
  kamikaze(t) {
    const s = this.stats;
    fire(this, t, s, this.x, this.naval ? G.terrain.waterLevel + 0.5 : this.y, this.z);
    this.vanish();
  }

  // ---------- Avions : toujours en mouvement, passes d'attaque, retour à la base pour réarmer ----------
  updatePlane(dt) {
    const s = this.stats, T = G.terrain;
    this.cd -= dt * this.rate;
    if (!this.home || this.home.dead || this.home.owner !== this.owner) this.home = G.buildings.find(b => b.owner === this.owner && b.type === 'airbase' && b.progress >= 1 && !b.dead) || null;
    if (this.landed) {
      this.rearmT -= dt;
      this.hp = Math.min(this.maxHp, this.hp + 15 * dt);
      if (!this.home) this.landed = false;
      if (this.rearmT <= 0) { this.landed = false; this.ammo = s.ammo; this.order = 'idle'; this.orbit = [this.x, this.z]; }
      this.place(); return;
    }
    if (this.target && (!targetable(this.target, this.owner) || !canHit(this, this.target))) this.target = null;
    if (this.ammo <= 0) { this.rtb = true; this.target = null; }
    this.scan -= dt;
    if (this.scan <= 0) {
      this.scan = 0.5;
      if (!this.rtb && !this.target && this.order !== 'move') this.target = this.findTarget(s.sight);
    }
    let px, pz;
    if (this.rtb && this.home) {
      [px, pz] = this.home.loc(-this.home.lw / 2 + 4, 3.5);
      if (Math.hypot(px - this.x, pz - this.z) < 9) {
        this.landed = true; this.rtb = false; this.rearmT = 10; this.path = []; this.target = null;
        const slot = G.units.filter(u => u.landed && u.home === this.home).length;
        [this.x, this.z] = this.home.loc(-this.home.lw / 2 + 5 + slot * 5, 3.5); this.heading = Math.PI / 2 + this.home.rot * Math.PI / 2; this.tilt = 0; this.bank = 0;
        this.y = T.groundY(this.x, this.z) + 1.4; this.place(); return;
      }
    } else if (this.target) { px = this.target.x; pz = this.target.z; }
    else if (this.path.length) {
      [px, pz] = this.path[0];
      if (Math.hypot(px - this.x, pz - this.z) < 14) { this.orbit = this.path.shift(); if (this.order === 'move') this.order = 'idle'; }
    } else {
      const o = this.orbit || (this.orbit = [this.x, this.z]);
      px = o[0]; pz = o[1];
    }
    const dist = Math.hypot(px - this.x, pz - this.z);
    let want = Math.atan2(px - this.x, pz - this.z);
    if (!this.target && !this.path.length && !this.rtb && dist < 26) want = this.heading + 1.2;   // tourne en rond
    if (!T.inside(this.x, this.z, 30)) want = Math.atan2(-this.x, -this.z);
    const da = angDiff(this.heading, want), turn = 1.3;
    this.heading += clamp(da, -dt * turn, dt * turn);
    this.bank += (clamp(-da, -1, 1) * 0.9 - this.bank) * Math.min(1, dt * 3);
    this.x += Math.sin(this.heading) * s.speed * dt; this.z += Math.cos(this.heading) * s.speed * dt;
    const wantY = T.groundY(this.x, this.z) + s.alt;
    this.y += clamp(wantY - this.y, -dt * 10, dt * 10);
    this.tilt = 0;
    const t = this.target;
    if (t && this.cd <= 0 && this.ammo > 0 && !(this.jamT > G.time)) {
      const d = distTo(t, this.x, this.z);
      const ok = s.weapon === 'bomb' ? d <= s.range : d <= s.range && Math.abs(angDiff(this.heading, Math.atan2(t.x - this.x, t.z - this.z))) < 0.35;
      if (ok) { this.shoot(t); this.ammo--; }
    }
    this.moving = true;
    this.place();
  }

  leaveTracks(d) {
    if (this.air || this.naval || d <= 0) return;
    this.trackD += d;
    const step = this.vehicle ? 0.9 : 0.75;
    if (this.trackD < step) return;
    this.trackD = 0;
    const sx = Math.cos(this.heading), sz = -Math.sin(this.heading);   // vecteur latéral
    if (this.vehicle) {
      const tr = this.stats.model === 'tracked';
      for (const side of [-1.25, 1.25]) addTrack(this.x + sx * side, this.z + sz * side, this.heading, tr ? 0.7 : 0.45, 1.35, tr ? 42 : 30);
    } else {
      this.foot = -(this.foot || 0.12);
      addTrack(this.x + sx * this.foot, this.z + sz * this.foot, this.heading, 0.22, 0.38, 16);
    }
  }

  tryMove(nx, nz) {
    const T = G.terrain;
    if (this.air) { this.x = clamp(nx, -T.half + 6, T.half - 6); this.z = clamp(nz, -T.half + 6, T.half - 6); return true; }
    const ok = this.naval ? (x, z) => T.isNavXZ(x, z) : (x, z) => T.walkable(...T.cellOf(x, z));
    if (ok(nx, nz)) { this.x = nx; this.z = nz; return true; }
    if (ok(nx, this.z)) { this.x = nx; return true; }
    if (ok(this.x, nz)) { this.z = nz; return true; }
    return false;
  }

  shoot(t) {
    const s = this.stats, ud = this.mesh.userData;
    this.cd = s.cd * rand(0.9, 1.15);
    if (s.stealth) this.revealT = G.time + 3;
    const h = this.naval ? G.terrain.waterLevel : G.terrain.groundY(this.x, this.z);
    let mx, my, mz;
    if (this.air) {
      this.side = -(this.side || 1);
      mx = this.x + Math.sin(this.heading) * 1.5 + Math.cos(this.heading) * this.side * 1.4; mz = this.z + Math.cos(this.heading) * 1.5 - Math.sin(this.heading) * this.side * 1.4; my = this.y - 0.6;
    } else if (ud.muzzle) {
      const [L, Y] = ud.muzzle;
      mx = this.x + Math.sin(this.turretA) * L; mz = this.z + Math.cos(this.turretA) * L; my = h + Y;
    } else {
      mx = this.x + Math.sin(this.heading) * 0.9; mz = this.z + Math.cos(this.heading) * 0.9; my = h + 1.4;
    }
    if (this.sub) my = G.terrain.waterLevel - 0.4;
    fire(this, t, s, mx, my, mz);
  }

  takeDamage(dmg, src, cause, ix, iz) {
    if (this.dead) return;
    if (this.downed) { this.downed = false; this.die(cause, ix, iz); return; }
    this.hp -= dmg;
    if (this.inf && (cause === 'bullet' || cause === 'sniper')) bloodSpray(this.x, G.terrain.height(this.x, this.z) + 1.3, this.z, 4, (this.x - ix) * 0.3, (this.z - iz) * 0.3);
    if (src && hostile(src.owner, this.owner) && !this.target && !this.goal && this.order !== 'move' && !src.dead && canHit(this, src)) {
      if (distTo(src, this.x, this.z) <= this.stats.range + 12) { this.target = src; if (this.order === 'idle' || this.order === 'amove') { this.order = 'engage'; this.repath = 0; } }
    }
    callHelp(this, src);
    if (this.hp <= 0) {
      // blessé grave plutôt que tué : un camarade peut venir le chercher
      const P = G.players[this.owner];
      const violent = cause === 'shell' || cause === 'artillery' || cause === 'rocket' || cause === 'nuke';
      if (this.inf && !violent && cause !== 'bleed' && Math.random() < (P.tech.has('medevac') ? 0.65 : 0.45)) { this.goDown(); return; }
      this.die(cause, ix, iz);
    }
  }

  // ---------- Blessés ----------
  goDown() {
    this.downed = true; this.hp = 1; this.bleed = G.players[this.owner].tech.has('medevac') ? 55 : 35;
    this.path = []; this.target = null; this.order = 'downed'; this.amove = null; this.clearMission();
    this.rescuer = null; this.dragger = null;
    G.selection.delete(this); this.ring.visible = false;
    bloodDecal(this.x, this.z, 0.9);
    sfx('scream', this.x, this.z, 0.4);
    this.place();
  }
  updateDowned(dt) {
    this.bleed -= dt;
    const P = this.mesh.userData.parts;
    P.armR.rotation.x = -1.6 + Math.sin(G.time * 3 + this.id) * 0.5;     // il agite le bras
    this.mesh.userData.anim?.set(this.mesh.userData.anim.has('prone') ? 'prone' : 'death', true);
    if (this.dragger && (this.dragger.dead || this.dragger.dragging !== this)) this.dragger = null;
    if (this.dragger) {
      const d = this.dragger;
      this.x = d.x - Math.sin(d.heading) * 1.3; this.z = d.z - Math.cos(d.heading) * 1.3; this.heading = d.heading + Math.PI;
      if (Math.random() < 0.15) bloodDecal(this.x, this.z, 0.35);
    }
    if (this.rescuer && (this.rescuer.dead || this.rescuer.goal !== this)) this.rescuer = null;
    if (Math.random() < 0.02) bloodSpray(this.x, G.terrain.groundY(this.x, this.z) + 0.3, this.z, 2);
    if (this.bleed <= 0) { this.downed = false; this.die('bleed', this.x, this.z); return; }
    this.place();
  }
  revive(frac) {
    this.downed = false; this.dragger = null; this.rescuer = null;
    this.hp = Math.max(1, this.maxHp * frac); this.order = 'idle';
    this.place();
  }

  die(cause, ix, iz) {
    this.dead = true;
    G.selection.delete(this);
    this.ring.visible = false; if (this.tag) this.tag.visible = false;
    if (this.rescuer) this.rescuer.goal = null;
    if (this.dragging) { this.dragging.dragger = null; this.dragging = null; }
    const T = G.terrain, y = T.groundY(this.x, this.z);
    // passagers
    if (this.cargo?.length) {
      if (this.vehicle) { for (const u of this.cargo) u.hp = u.maxHp * 0.4; this.unload(); }
      for (const u of this.cargo) u.dead = true;
      this.cargo = [];
    }
    if (this.air) {
      explosion(this.x, this.y, this.z, this.stats.drone ? 0.5 : 0.8, true);
      sfx('boom', this.x, this.z, 0.8);
      if (this.stats.model === 'loiter') { G.scene.remove(this.mesh); return; }
      const char = mat(0x1d1b19);
      this.mesh.traverse(o => { if (o.isMesh && o !== this.ring && !o.userData.tag) o.material = char; });
      const sp = this.plane ? this.stats.speed * 0.7 : 6;
      const hx = Math.sin(this.heading) * sp, hz = Math.cos(this.heading) * sp;
      throwBody(this.mesh, hx, 2, hz, 0, { r: 0.6, life: 60, smoke: 0.8, spinY: this.plane ? 2 : 7, onLand: (o) => {
        const x = o.position.x, z = o.position.z;
        explosion(x, T.height(x, z) + 1, z, this.plane ? 2 : 1.6); sfx('boom', x, z, 1);
        if (T.height(x, z) > T.waterLevel) { T.crater(x, z, 3, 1); addEmitter(x, T.height(x, z) + 1.2, z, 18, 'fire', 1.3); }
        T.trees.blast(x, z, 6);
        splashDamage(x, z, 5, 80, this, 'artillery');
      } });
      return;
    }
    if (this.naval) {
      explosion(this.x, T.waterLevel + 1, this.z, 1.2, true);
      waterSplash(this.x, this.z, 1.5);
      sfx('boom', this.x, this.z, 1);
      const char = mat(0x26231f);
      this.mesh.traverse(o => { if (o.isMesh && o !== this.ring && !o.userData.tag) o.material = char; });
      addEmitter(this.x, T.waterLevel + 1.5, this.z, 10, 'fire', 1.2);
      G.sinking.push({ m: this.mesh, t: 0, roll: rand(-1, 1) });
      return;
    }
    if (this.vehicle) {
      explosion(this.x, y + 1, this.z, 1.3);
      sfx('boom', this.x, this.z, 1);
      const tur = this.mesh.userData.turret;
      const char = mat(0x1d1b19);
      this.mesh.traverse(o => { if (o.isMesh && o !== this.ring && !o.userData.tag) o.material = char; });
      if (tur && tur.children.length) {
        G.scene.attach(tur);
        throwBody(tur, rand(-4, 4), rand(12, 20), rand(-4, 4), 5, { r: 0.6, life: 50, smoke: 0.3 });
      }
      throwBody(this.mesh, 0, 0, 0, 0, { r: 0, life: 50 });
      addEmitter(this.x, y + 1.6, this.z, 14, 'fire', 1.1);
      splashDamage(this.x, this.z, 3, 30, this, 'shell');
      return;
    }
    const P = this.mesh.userData.parts;
    const violent = cause === 'shell' || cause === 'artillery' || cause === 'rocket' || cause === 'nuke';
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
      this.mesh.userData.anim?.stop(0);
      G.scene.remove(this.mesh);
    } else {
      // chute du corps
      const an = this.mesh.userData.anim;
      if (an) { an.set('death', true); an.stop(5); }
      else { this.mesh.rotation.x = -Math.PI / 2 * (this.downed || Math.random() < 0.5 ? 1 : -1); this.mesh.position.y = y + 0.25; }
      throwBody(this.mesh, 0, 1, 0, 0, { r: 0.25, life: 30 });
      bloodDecal(this.x, this.z, 1.1);
      bloodSpray(this.x, y + 1, this.z, 8);
    }
  }
}

// ===================== BÂTIMENTS =====================
export class Building {
  constructor(owner, type, x, z, built = true, rot = 0) {
    const st = BUILDINGS[type] || PROPS[type];
    this.rot = st.shore || st.onOil ? 0 : (rot & 3);   // orientation par quarts de tour, choisie à la pose
    this.id = G.nextId++; this.owner = owner; this.type = type; this.isBuilding = true; this.stats = st;
    this.x = x; this.z = z;
    this.maxHp = st.hp; this.hp = built ? st.hp : st.hp * 0.1;
    this.progress = built ? 1 : 0;
    this.queue = []; this.prod = 0;
    this.cd = 0; this.turretA = 0; this.target = null; this.scan = 0;
    this.charge = 0; this.cpT = 0; this.det = 0;
    this.buildMesh();
    this.rally = this.loc(0, this.ld / 2 + 7);
    const T = G.terrain;
    if (!st.mines) T.mark(x, z, this.w, this.d, 1);
    if (!st.mines && owner >= 0 && !built) this.evict();
    if (type === 'derrick') { const o = G.oil.find(o => Math.hypot(o.x - x, o.z - z) < 4); if (o) { o.taken = this; this.oil = o; } }
    if (owner >= 0) G.buildings.push(this); else { this.pid = G.propSeq = (G.propSeq || 0) + 1; G.props.push(this); }
  }
  // vente : rend la moitié du prix, au prorata de l'état
  sell() {
    if (this.dead || this.type === 'hq') return 0;
    const P = G.players[this.owner], back = Math.round((this.stats.cost || 0) * 0.5 * Math.max(0.2, this.hp / this.maxHp) * Math.max(0.3, this.progress));
    P.money += back; G.loading = true; this.destroy(this.x, this.z); G.loading = false;
    G.scene.remove(this.parts.group);
    return back;
  }
  // les unités au sol présentes sur l'emprise s'écartent avant le chantier
  evict() {
    const T = G.terrain, hw = this.w / 2 + 2.5, hd = this.d / 2 + 2.5;
    for (const u of G.units) {
      if (u.air || u.naval || u.dead || Math.abs(u.x - this.x) > hw - 1 || Math.abs(u.z - this.z) > hd - 1) continue;
      // sortie par le côté le plus proche, sinon un autre
      const dx = u.x - this.x, dz = u.z - this.z;
      const c = [[Math.sign(dx || 1) * (hw + u.stats.radius), dz, hw - Math.abs(dx)], [dx, Math.sign(dz || 1) * (hd + u.stats.radius), hd - Math.abs(dz)],
        [-Math.sign(dx || 1) * (hw + u.stats.radius), dz, hw + Math.abs(dx)], [dx, -Math.sign(dz || 1) * (hd + u.stats.radius), hd + Math.abs(dz)]].sort((p, q) => p[2] - q[2]);
      const out = c.find(([ox, oz]) => T.walkable(...T.cellOf(this.x + ox, this.z + oz)));
      if (!out) continue;
      u.evictTo = [this.x + out[0], this.z + out[1]];
    }
  }
  buildMesh() {
    const st = this.stats, type = this.type, T = G.terrain;
    const F = this.owner >= 0 ? G.players[this.owner].F : null;
    const S = makeStructure(type, F);
    this.parts = S;
    this.w = S.info.w ? Math.ceil(S.info.w) + 1 : st.w; this.d = S.info.d ? Math.ceil(S.info.d) + 1 : st.d;
    this.chunksLeft = S.chunks.slice();
    const x = this.x, z = this.z;
    this.y = Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([a, b]) => T.height(x + a * this.w / 2, z + b * this.d / 2)));
    if (st.shore) this.y = Math.max(this.y, T.waterLevel + 0.4);
    S.group.position.set(x, this.y, z);
    if (type === 'barn') this.w += 5;
    if (type === 'plant') this.d += 6;
    if (!S.info.noFound) {
      const found = new G.THREE.Mesh(new G.THREE.BoxGeometry(this.w + 0.6, 3, this.d + 0.6), mat(PROPS[type] ? 0x4e4a44 : 0x4d4b47));
      found.position.y = -1.45; found.receiveShadow = true; S.group.add(found);
    }
    if (st.shore) {   // le quai regarde vers l'eau
      const n = T.nearestNav(x, z, 40);
      if (n) S.group.rotation.y = Math.atan2(n[0] - x, n[1] - z);
    }
    if (this.rot) { S.group.rotation.y = this.rot * Math.PI / 2; if (this.rot & 1) [this.w, this.d] = [this.d, this.w]; }
    // terrain en pente : on nivelle sous l'emprise (déblai et remblai) pour que rien ne finisse sous terre, et on dégage arbres et petits décors
    if (!st.mines && !st.obstacle && !st.shore) {
      const hs = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]].map(([a, b]) => T.height(x + a * this.w / 2, z + b * this.d / 2));
      this.y = Math.max((Math.min(...hs) + Math.max(...hs)) / 2, T.waterLevel + 0.3);
      T.flatten(x, z, this.w + 1.5, this.d + 1.5, this.y);
      T.trees.clear(x, z, this.w + 2, this.d + 2);
      if (this.owner >= 0) blastDecor(x, z, Math.max(this.w, this.d) / 2 + 1);
      S.group.position.y = this.y;
    }
    this.ring = makeRing(Math.max(this.w, this.d) * 0.75, 0x5dff6a); this.ring.visible = false; this.ring.position.y = 0.2;
    S.group.add(this.ring);
    G.scene.add(S.group);
    if (S.info.smoke) this.emitters = S.info.smoke.map(([lx, sy, lz]) => { const [ex, ez] = this.loc(lx, lz); const e = { x: ex, y: this.y + sy, z: ez, life: 1e9, kind: 'smoke', s: 1.6, acc: 0 }; addEmitter(e.x, e.y, e.z, 1e9, 'smoke', 1.6); return e; });
    this.setBuildScale();
  }
  get name() { return this.stats.name; }
  // dimensions et repère propres au bâtiment (avant rotation) : la façade est du côté +Z local
  get lw() { return this.rot & 1 ? this.d : this.w; }
  get ld() { return this.rot & 1 ? this.w : this.d; }
  loc(lx, lz) { const a = this.rot * Math.PI / 2, c = Math.cos(a), n = Math.sin(a); return [this.x + lx * c + lz * n, this.z - lx * n + lz * c]; }
  setBuildScale() { this.parts.group.scale.y = 0.08 + 0.92 * this.progress; }

  // Capture par un sapeur : le bâtiment change de camp (et de couleurs)
  capture(owner, by) {
    if (this.dead || this.type === 'hq') { say(owner, 'Le QG ne peut pas être capturé'); return; }
    const old = this.owner;
    say(old, `${this.name} capturé par l'ennemi !`);
    say(owner, `${this.name} capturé`);
    G.scene.remove(this.parts.group);
    const frac = this.hp / this.maxHp;
    this.owner = owner; this.queue = []; this.prod = 0; this.target = null; this.seen = true;
    this.buildMesh();
    this.hp = this.maxHp * Math.max(0.3, frac);
    G.selection.delete(this);
  }
  // Infiltration par un espion
  infiltrate(spy) {
    const me = spy.owner, P = G.players[me], V = G.players[this.owner];
    switch (this.type) {
      case 'hq': case 'derrick': case 'depot': { const k = Math.min(V.money, 1500); V.money -= k; P.money += k; say(me, `Espion : ${Math.round(k)} $ volés`); break; }
      case 'power': V.blackoutT = G.time + 45; say(me, 'Espion : centrale sabotée, black-out 45 s'); break;
      case 'research': if (V.cp > 0) { V.cp--; P.cp++; } else P.cp++; say(me, 'Espion : un point de commandement volé'); break;
      case 'barracks': case 'factory': case 'helipad': case 'airbase': case 'shipyard': this.queue = []; this.stopT = G.time + 40; say(me, `Espion : ${this.name} paralysé 40 s`); break;
      default: G.reveal.push({ x: this.x, z: this.z, r: 120, t: G.time + 60, owner: me }); say(me, 'Espion : secteur ennemi révélé 60 s');
    }
    if (this.type === 'intel' || this.type === 'hq') G.reveal.push({ x: this.x, z: this.z, r: 160, t: G.time + 45, owner: me });
    say(this.owner, `Infiltration ennemie : ${this.name}`);
  }

  queueUnit(kind) {
    const P = G.players[this.owner], st = unitStats(kind, P.faction, P);
    if (P.money < st.cost || this.queue.length >= 8) return false;
    P.money -= st.cost; this.queue.push(kind); return true;
  }
  spawnUnit(kind) {
    const P = G.players[this.owner], st = unitStats(kind, P.faction, P), T = G.terrain;
    let [x, z] = this.loc(rand(-1.5, 1.5), this.ld / 2 + 2.2);
    if (st.naval) {
      const n = T.nearestNav(this.x, this.z, 45);
      if (!n) { P.money += st.cost; say(this.owner, 'Pas d\'eau profonde près du chantier naval'); return null; }
      [x, z] = n;
    } else if (st.plane) { [x, z] = this.loc(-this.lw / 2 + 3, 3.5); }
    else if (st.armor === 'air') { x = this.x; z = this.z; }
    const u = new Unit(this.owner, kind, x, z);
    u.heading = (st.plane ? Math.PI / 2 : 0) + this.rot * Math.PI / 2;
    if (st.plane) { u.home = this; u.y = T.groundY(x, z) + 3; }
    const [rx, rz] = this.rally;
    u.moveTo(rx + rand(-3, 3), rz + rand(-3, 3));
    if (this.owner === G.me) sfx('ready', this.x, this.z, 0.5);
    return u;
  }
  update(dt) {
    const st = this.stats, P = G.players[this.owner];
    if (this.repairing) {   // réparation payante : 4 % des PV par seconde
      const need = this.maxHp - this.hp, step = Math.min(need, this.maxHp * 0.04 * dt), cost = step / this.maxHp * (st.cost || 0) * 0.35;
      if (need <= 0.5 || this.progress < 1) this.repairing = false;
      else if (P.money >= cost) { P.money -= cost; this.hp += step; }
    }
    if (this.progress < 1) {
      const rate = 1 / st.time;
      this.progress = Math.min(1, this.progress + rate * dt);
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.9 * rate * dt);
      this.setBuildScale();
      if (Math.random() < 0.3) dust(this.x + rand(-this.w / 2, this.w / 2), this.y + 0.5, this.z + rand(-this.d / 2, this.d / 2), 0.8);
      if (this.progress >= 1 && this.owner === G.me) sfx('done', this.x, this.z, 0.6);
      return;
    }
    if (this.queue.length) {
      const kind = this.queue[0], ust = unitStats(kind, P.faction, P);
      const blocked = this.stopT > G.time || P.cyberT > G.time;
      if (!blocked) this.prod += dt * (P.prodMul || 1) * (P.lowPower ? 0.5 : 1) * (P.tech.has('prod') ? 1.2 : 1);
      if (this.prod >= ust.time) { this.prod = 0; this.queue.shift(); this.spawnUnit(kind); }
    }
    const info = this.parts.info;
    if (this.type === 'derrick' && info.pump?.parent === this.parts.group) info.pump.rotation.x = Math.sin(G.time * 2) * 0.25;
    if (info.spin && !P.lowPower) info.spin.rotation.y += dt * 0.8;
    if (info.lens) info.lens.material.color.setHex(this.charge >= 1 ? 0xff3a2a : 0x4a1a14);
    if (st.weapon) this.updateDefense(dt);
    if (st.cp) { this.cpT += dt * (P.lowPower ? 0.5 : 1); if (this.cpT >= st.cp) { this.cpT = 0; P.cp++; if (this.owner === G.me) G.log?.('+1 point de commandement'); } }
    if (st.super && this.charge < 1 && !P.lowPower) {
      const C = { nuke: 300, laser: 200, hyper: 150 }[st.super];
      this.charge = Math.min(1, this.charge + dt / C);
      if (this.charge >= 1) { if (this.owner === G.me) G.log?.(`${this.name} prêt`); else if (st.super === 'nuke') { G.log?.('Alerte : un silo nucléaire ennemi est armé !'); sfx('alarm', 0, 0, 1); } }
    }
    if (st.mines) this.updateMines();
    if (this.hp < this.maxHp * 0.45 && Math.random() < 0.2 * (1 - this.hp / this.maxHp)) {
      const px = this.x + rand(-this.w / 3, this.w / 3), pz = this.z + rand(-this.d / 3, this.d / 3);
      if (Math.random() < 0.5) fireBurst(px, this.y + st.h * 0.7, pz, 1.2); else smokePuff(px, this.y + st.h, pz, 1.4, 0.12);
    }
  }
  updateDefense(dt) {
    const s = this.stats, top = this.parts.info.top, P = G.players[this.owner];
    if (top && top.parent !== this.parts.group) return;   // tourelle arrachée
    this.cd -= dt * (P.lowPower ? 0.5 : 1); this.scan -= dt;
    if (this.jamT > G.time) return;
    if (this.target && (!targetable(this.target, this.owner) || distTo(this.target, this.x, this.z) > s.range)) this.target = null;
    if (!this.target && this.scan <= 0) {
      this.scan = 0.5;
      let bd = s.range;
      for (const u of G.units) if (hostile(this.owner, u.owner) && targetable(u, this.owner) && canHit(this, u)) { const d = distTo(u, this.x, this.z); if (d < bd) { bd = d; this.target = u; } }
    }
    if (!this.target) return;
    const want = Math.atan2(this.target.x - this.x, this.target.z - this.z);
    if (top) { this.turretA += clamp(angDiff(this.turretA, want), -dt * 2.5, dt * 2.5); top.rotation.y = this.turretA - this.rot * Math.PI / 2; }
    else this.turretA = want;
    if (Math.abs(angDiff(this.turretA, want)) < 0.1 && this.cd <= 0) {
      this.cd = s.cd;
      const L = top ? (this.type === 'coastal' ? 7 : 3.6) : this.w / 2;
      fire(this, this.target, s, this.x + Math.sin(this.turretA) * L, this.y + (this.type === 'bunker' ? 1.5 : 1.8), this.z + Math.cos(this.turretA) * L);
    }
  }
  updateMines() {
    this.scan -= 0.016;
    for (const u of G.units) {
      if (u.air || u.naval || u.dead || !hostile(this.owner, u.owner)) continue;
      if (Math.abs(u.x - this.x) < this.w / 2 && Math.abs(u.z - this.z) < this.d / 2) {
        for (let k = 0; k < 3; k++) {
          const x = u.x + rand(-2, 2), z = u.z + rand(-2, 2), T = G.terrain;
          explosion(x, T.height(x, z), z, 1.1); T.crater(x, z, 2.2, 0.8);
        }
        sfx('boom', u.x, u.z, 1);
        splashDamage(u.x, u.z, 5, 260, this, 'shell', null, { inf: 1, veh: 1, naval: 0, bld: 0 });
        this.destroy(this.x, this.z);
        return;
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
    callHelp(this, src);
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
    const st = this.stats;
    if (!st.mines) G.terrain.mark(this.x, this.z, this.w, this.d, -1);
    if (this.oil) this.oil.taken = null;
    this.queue = [];
    if (st.mines || st.obstacle) {
      this.breakChunks(this.chunksLeft.length, ix, iz, 4);
      if (st.mines) G.scene.remove(this.parts.group);
      return;
    }
    if (!G.loading) sfx('collapse', this.x, this.z, 1);
    if (!G.loading) explosion(this.x, this.y + 2, this.z, 1.8);
    for (let k = 0; k < 3 && !G.loading; k++) G.timers.push({ t: G.time + 0.15 + k * 0.22, f: () => explosion(this.x + rand(-this.w / 3, this.w / 3), this.y + rand(1, 4), this.z + rand(-this.d / 3, this.d / 3), 1) });
    this.breakChunks(this.chunksLeft.length, ix, iz, 7);
    const g = this.parts.group;
    const core = this.parts.core;
    // ruines : le noyau s'affaisse en tas de gravats
    if (core) { core.material = mat(0x2f2b28); core.scale.y = 0.18; core.position.y = st.h * 0.08; }
    g.scale.y = 1;
    for (let k = 0; k < Math.min(60, Math.round(this.w * this.d / 10)); k++) {
      const r = new G.THREE.Mesh(new G.THREE.BoxGeometry(rand(0.6, 1.8), rand(0.3, 1), rand(0.6, 1.8)), mat([0x6d6a66, 0x55524e, 0x7a6f62][k % 3]));
      r.position.set(rand(-this.w / 2, this.w / 2), rand(0.2, 1.2), rand(-this.d / 2, this.d / 2)); r.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      r.castShadow = true; g.add(r);
    }
    if (this.emitters) for (const e of this.emitters) e.dead = true;
    if (!G.loading) { addEmitter(this.x, this.y + 1, this.z, 25, 'fire', 1.6); addEmitter(this.x + 2, this.y + 2, this.z - 1, 40, 'smoke', 2); }
    if (st.super === 'nuke' && this.charge > 0.5) { explosion(this.x, this.y + 2, this.z, 3); splashDamage(this.x, this.z, 14, 400, this, 'artillery'); }
  }
}

// Une unité ou un bâtiment attaqué appelle les unités proches au repos : elles ripostent puis reviennent à leur poste.
export function callHelp(victim, src) {
  if (!src || src.dead || !src.isUnit || !hostile(src.owner, victim.owner) || victim.owner < 0) return;
  if (victim.helpT > G.time) return;
  victim.helpT = G.time + 1.5;
  for (const u of G.units) {
    if (u.owner !== victim.owner || u === victim || u.dead || u.downed || u.goal || u.plane || u.target || u.stats.weapon === 'none') continue;
    if (u.order !== 'idle' && u.order !== 'amove') continue;
    if (!canHit(u, src) || !visibleTo(src, u.owner)) continue;
    if (Math.hypot(u.x - victim.x, u.z - victim.z) > 40 || u.naval !== src.naval && !u.stats.range) continue;
    if (!u.amove) u.amove = [u.x, u.z];
    u.target = src; u.order = 'engage'; u.repath = 0;
  }
}

export function hpFrac(e) { return Math.max(0, e.hp) / e.maxHp; }

// Bâtiments où l'on refait le plein (rayon autour du bâtiment)
export const REFUEL = { helipad: 10, airbase: 10, depot: 16, hq: 12, repair: 12 };

// ===================== PASSES GLOBALES =====================
// Auras (soins, réparations, ravitaillement, brouillage) et détection des furtifs, toutes les 0,5 s.
export function auras(dt) {
  const U = G.units;
  for (const u of U) u.rate = 1;
  for (const a of U) {
    if (a.dead || a.downed) continue;
    const s = a.stats;
    if (s.resupply) for (const u of U) if (allied(u.owner, a.owner) && Math.hypot(u.x - a.x, u.z - a.z) < s.resupply) {
      u.rate = 1.35;
      if (u.fuel !== null && (u.vehicle || u.grounded)) u.fuel = Math.min(1, u.fuel + 0.12 * dt);
    }
    if (s.repairVeh) for (const u of U) if (allied(u.owner, a.owner) && (u.vehicle || u.air) && !u.plane && u !== a && Math.hypot(u.x - a.x, u.z - a.z) < 10) u.hp = Math.min(u.maxHp, u.hp + s.repairVeh * dt);
    if (s.heal) for (const u of U) if (u.inf && !u.downed && allied(u.owner, a.owner) && Math.hypot(u.x - a.x, u.z - a.z) < 9) u.hp = Math.min(u.maxHp, u.hp + s.heal * dt);
    if (s.jam) {
      for (const p of G.projectiles.slice()) if ((p.w && JAMMABLE.has(p.w)) && hostile(p.owner, a.owner) && Math.hypot(p.x - a.x, p.z - a.z) < s.jam && Math.random() < 0.35) intercept(p);
      for (const u of U) if (u.stats.drone && hostile(u.owner, a.owner) && Math.hypot(u.x - a.x, u.z - a.z) < s.jam) u.takeDamage(18 * dt * 2, a, 'bullet', u.x, u.z);
    }
  }
  for (const b of G.buildings) {
    const rf = REFUEL[b.type];
    if (rf && b.progress >= 1 && !b.dead) for (const u of U) if (u.fuel !== null && u.fuel < 1 && allied(u.owner, b.owner) && distTo(b, u.x, u.z) < rf && (u.vehicle || u.grounded)) u.fuel = Math.min(1, u.fuel + (u.grounded ? 0.3 : 0.15) * dt);
    const h = b.stats.heal;
    if (!h || b.progress < 1 || b.dead) continue;
    for (const u of U) if (allied(u.owner, b.owner) && !u.downed && distTo(b, u.x, u.z) < h.r) {
      const r = u.inf ? h.inf : u.air ? (h.air || 0) : u.vehicle ? h.veh : 0;
      if (r) u.hp = Math.min(u.maxHp, u.hp + r * dt);
    }
  }
  // protection active : interception d'une partie des roquettes visant les véhicules
  for (const p of G.projectiles.slice()) {
    if (p.apsChecked || p.kind !== 'homing' || !p.t || !p.t.vehicle) continue;
    if (Math.hypot(p.x - p.t.x, p.z - p.t.z) > 14) continue;
    p.apsChecked = true;
    if (G.players[p.t.owner].tech.has('aps') && Math.random() < 0.3) intercept(p);
  }
  detection();
}

function detection() {
  const stealthy = [...G.units.filter(u => u.stats.stealth && !u.dead), ...G.buildings.filter(b => b.stats.mines && !b.dead)];
  if (!stealthy.length) return;
  const detectors = [];
  for (const b of G.buildings) if (b.stats.detect && b.progress >= 1 && !b.dead) detectors.push([b.owner, b.x, b.z, b.stats.detect, false]);
  for (const u of G.units) {
    if (u.dead || u.inside) continue;
    if (u.stats.detect) detectors.push([u.owner, u.x, u.z, u.stats.detect, false]);
    if (u.stats.asw) detectors.push([u.owner, u.x, u.z, u.stats.asw, true]);
  }
  for (const e of stealthy) {
    e.det = 0;
    for (const [o, x, z, r, asw] of detectors) {
      if (!hostile(o, e.owner)) continue;
      if (asw ? !e.sub : e.sub) continue;
      if (Math.hypot(e.x - x, e.z - z) < r) e.det |= 1 << teamOf(o);
    }
    // à très courte distance, l'infanterie repère un furtif terrestre
    if (!e.sub && !e.isBuilding) for (const u of G.units) if (hostile(u.owner, e.owner) && !u.dead && !u.inside && Math.hypot(u.x - e.x, u.z - e.z) < 5) e.det |= 1 << teamOf(u.owner);
  }
}

// Les blessés appellent à l'aide : un infirmier ou un camarade proche vient les chercher.
export function assignRescuers() {
  for (const w of G.units) {
    if (!w.downed || w.rescuer || w.dead) continue;
    let best = null, bd = 1e9;
    for (const u of G.units) {
      if (u.owner !== w.owner || !u.inf || u.downed || u.dead || u.goal || u.stats.spy || u.stats.engineer) continue;
      if (!(u.order === 'idle' || u.order === 'amove' || u.order === 'engage' || u.stats.heal)) continue;
      const d = Math.hypot(u.x - w.x, u.z - w.z) - (u.stats.heal ? 20 : 0);
      if (d < bd && d < 24) { bd = d; best = u; }
    }
    if (best) { best.mission('rescue', w); w.rescuer = best; }
  }
}

// Capacité du joueur : unités en vie + en file, et plafond donné par le QG, les baraquements et les hangars
export function capInfo(owner) {
  const c = { inf: { n: 0, max: 0 }, veh: { n: 0, max: 0 }, air: { n: 0, max: 0 } };
  for (const u of G.units) if (u.owner === owner && !u.dead) { const g = CAP_OF[UNITS[u.kind]?.from]; if (g) c[g].n++; }
  for (const b of G.buildings) {
    if (b.owner !== owner || b.dead) continue;
    for (const k of b.queue || []) { const g = CAP_OF[UNITS[k]?.from]; if (g) c[g].n++; }
    const cap = BUILDINGS[b.type]?.cap;
    if (cap && b.progress >= 1) for (const g in cap) c[g].max += cap[g];
  }
  return c;
}
