// Effets : particules (feu, fumée, poussière, sang), débris physiques, décalcomanies, traçantes.
import { G, rand } from './state.js';
import { patchMaterial } from './fow.js';

let fx;   // { add: ParticleSystem, norm: ParticleSystem, bodies, decals, tracers, emitters }

class Particles {
  constructor(cap, additive) {
    const THREE = G.THREE;
    this.cap = cap; this.n = 0;
    this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 4); this.size = new Float32Array(cap);
    this.vel = new Float32Array(cap * 3); this.life = new Float32Array(cap); this.max = new Float32Array(cap);
    this.grow = new Float32Array(cap); this.grav = new Float32Array(cap); this.base = new Float32Array(cap * 4); this.s0 = new Float32Array(cap);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    this.geo = geo;
    const m = new THREE.ShaderMaterial({
      uniforms: { scale: { value: window.innerHeight * 0.5 } },
      vertexShader: `attribute float size; attribute vec4 color; varying vec4 vC; uniform float scale;
        void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec4 vC; void main(){ vec2 c=gl_PointCoord-0.5; float d=length(c); if(d>0.5) discard; float a=smoothstep(0.5,0.15,d); gl_FragColor=vec4(vC.rgb, vC.a*a); }`,
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mat = m;
    this.points = new THREE.Points(geo, m); this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
    G.scene.add(this.points);
  }
  spawn(x, y, z, vx, vy, vz, size, r, g, b, a, life, grow = 1, grav = 0) {
    if (this.n >= this.cap) return;
    const i = this.n++;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.base.set([r, g, b, a], i * 4); this.col.set([r, g, b, a], i * 4);
    this.size[i] = size; this.s0[i] = size; this.life[i] = life; this.max[i] = life; this.grow[i] = grow; this.grav[i] = grav;
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.kill(i); continue; }
      const t = 1 - this.life[i] / this.max[i];
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      for (let k = 0; k < 3; k++) { this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt; this.vel[i * 3 + k] *= 1 - 1.2 * dt; }
      this.size[i] = this.s0[i] * (1 + (this.grow[i] - 1) * t);
      this.col[i * 4 + 3] = this.base[i * 4 + 3] * (1 - t);
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    for (const k of ['position', 'color', 'size']) this.geo.attributes[k].needsUpdate = true;
  }
  kill(i) {
    const j = --this.n;
    if (i === j) return;
    for (const [arr, w] of [[this.pos, 3], [this.vel, 3], [this.col, 4], [this.base, 4]]) for (let k = 0; k < w; k++) arr[i * w + k] = arr[j * w + k];
    for (const arr of [this.size, this.s0, this.life, this.max, this.grow, this.grav]) arr[i] = arr[j];
  }
}

export function initEffects() {
  const THREE = G.THREE;
  const tracerCap = 256;
  const tp = new Float32Array(tracerCap * 6), tc = new Float32Array(tracerCap * 6);
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3));
  tg.setAttribute('color', new THREE.BufferAttribute(tc, 3));
  const lines = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  lines.frustumCulled = false; G.scene.add(lines);
  fx = {
    add: new Particles(5000, true), norm: new Particles(9000, false),
    bodies: [], decals: [], emitters: [], beams: [],
    tracers: { list: [], tp, tc, tg, cap: tracerCap },
    decalGeo: new THREE.CircleGeometry(1, 9),
    bloodMat: [0x4a0808, 0x5a0b0b, 0x380606].map(c => patchMaterial(new THREE.MeshLambertMaterial({ color: c, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))),
    dirtMat: patchMaterial(new THREE.MeshLambertMaterial({ color: 0x2a2219, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })),
    scorchMat: patchMaterial(new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })),
  };
  window.addEventListener('resize', () => { fx.add.mat.uniforms.scale.value = fx.norm.mat.uniforms.scale.value = window.innerHeight * 0.5; });
}

export function explosion(x, y, z, power = 1, air = false) {
  const p = power;
  const T0 = G.terrain;
  if (!air && T0 && T0.height(x, z) < T0.waterLevel - 0.2 && y < T0.waterLevel + 1.5) { waterSplash(x, z, power); return; }
  // colonne de terre et de fumée qui reste en l'air (impacts au sol)
  if (!air && p >= 0.75) {
    const n = 14 * p;
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.28), s = rand(0.5, 3) * Math.sqrt(p), gr = rand(0.17, 0.3);
      fx.norm.spawn(x + rand(-0.8, 0.8) * p, y + rand(0, 1.5), z + rand(-0.8, 0.8) * p, Math.cos(a) * s, rand(5, 15) * Math.sqrt(p), Math.sin(a) * s,
        rand(2.5, 4.5) * p, gr * 1.15, gr, gr * 0.82, 0.85, rand(3.5, 7), 3.4, 2.2);
    }
    for (let i = 0; i < 6 * p; i++) fx.norm.spawn(x + rand(-2, 2) * p, y + rand(0.5, 2), z + rand(-2, 2) * p, rand(-0.6, 0.6), rand(0.4, 1.2), rand(-0.6, 0.6), rand(4, 7) * p, 0.42, 0.41, 0.4, 0.45, rand(8, 14), 2.6, -0.05);
  }
  // éclair
  fx.add.spawn(x, y + 1, z, 0, 0, 0, 9 * p, 1, 0.9, 0.6, 1, 0.12, 1.5);
  for (let i = 0; i < 22 * p; i++) {
    const a = rand(0, 6.28), s = rand(2, 11) * Math.sqrt(p);
    fx.add.spawn(x, y + 0.8, z, Math.cos(a) * s, rand(3, 12) * Math.sqrt(p), Math.sin(a) * s, rand(2, 4) * p, 1, rand(0.35, 0.7), 0.1, 1, rand(0.3, 0.7), 2.2, 4);
  }
  for (let i = 0; i < 16 * p; i++) {
    const a = rand(0, 6.28), s = rand(1, 5);
    const gr = rand(0.12, 0.22);
    fx.norm.spawn(x + rand(-1, 1), y + rand(0.5, 2), z + rand(-1, 1), Math.cos(a) * s, rand(2, 7), Math.sin(a) * s, rand(3, 5) * p, gr, gr * 0.95, gr * 0.9, 0.75, rand(2, 4.5), 3.2, -0.6);
  }
  // terre projetée
  const T = G.terrain;
  for (let i = 0; i < 26 * p; i++) {
    const a = rand(0, 6.28), s = rand(3, 13) * Math.sqrt(p);
    fx.norm.spawn(x, y + 0.3, z, Math.cos(a) * s, rand(8, 20) * Math.sqrt(p), Math.sin(a) * s, rand(0.35, 0.8), 0.28, 0.22, 0.15, 1, rand(0.8, 1.6), 1, 26);
  }
  // étincelles
  for (let i = 0; i < 10 * p; i++) {
    const a = rand(0, 6.28), s = rand(8, 20);
    fx.add.spawn(x, y + 1, z, Math.cos(a) * s, rand(6, 18), Math.sin(a) * s, 0.35, 1, 0.8, 0.3, 1, rand(0.4, 1), 1, 20);
  }
  if (T && power >= 1 && !air) { scorchDecal(x, z, 1.8 * power); dirtSplatter(x, z, power); }
}

// Gerbe d'eau
export function waterSplash(x, z, p = 1) {
  const y = G.terrain.waterLevel;
  for (let i = 0; i < 30 * p; i++) {
    const a = rand(0, 6.28), s = rand(0.5, 4) * Math.sqrt(p);
    fx.norm.spawn(x, y, z, Math.cos(a) * s, rand(8, 22) * Math.sqrt(p), Math.sin(a) * s, rand(1, 2.5) * p, 0.78, 0.82, 0.85, 0.85, rand(1, 2.2), 2.2, 18);
  }
  for (let i = 0; i < 8 * p; i++) fx.norm.spawn(x + rand(-2, 2), y + 0.3, z + rand(-2, 2), rand(-1, 1), 0.5, rand(-1, 1), rand(2, 4) * p, 0.8, 0.84, 0.86, 0.5, rand(2, 3), 2.5, 0);
}

// Éclaboussures de terre sombre autour d'un cratère
function dirtSplatter(x, z, p) {
  const T = G.terrain;
  for (let k = 0; k < 4 + p * 4; k++) {
    const a = rand(0, 6.28), r = rand(1.2, 3.8) * p, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    const m = new G.THREE.Mesh(fx.decalGeo, fx.dirtMat);
    m.rotation.x = -Math.PI / 2; m.rotation.z = a; m.scale.set(rand(0.3, 0.9) * p, rand(0.15, 0.4) * p, 1);
    m.position.set(px, T.height(px, pz) + 0.08, pz);
    G.scene.add(m); fx.decals.push({ m, t: 120 });
  }
  trimDecals();
}

// Champignon nucléaire
export function nukeFx(x, z) {
  const T = G.terrain, y = T.height(x, z);
  fx.add.spawn(x, y + 6, z, 0, 0, 0, 120, 1, 0.95, 0.8, 1, 0.6, 2);
  for (let i = 0; i < 260; i++) {
    const a = rand(0, 6.28), s = rand(10, 45);
    fx.norm.spawn(x, y + 1, z, Math.cos(a) * s, rand(0, 3), Math.sin(a) * s, rand(5, 9), 0.36, 0.32, 0.28, 0.8, rand(4, 8), 3, -0.2);
  }
  for (let i = 0; i < 180; i++) {
    const h = rand(0, 1);
    fx.norm.spawn(x + rand(-3, 3), y + 2, z + rand(-3, 3), rand(-1.5, 1.5), 18 + h * 28, rand(-1.5, 1.5), rand(5, 9), 0.4, 0.35, 0.3, 0.85, rand(6, 12), 3.5, 6);
  }
  for (let i = 0; i < 160; i++) {
    const a = rand(0, 6.28), s = rand(4, 16);
    fx.add.spawn(x, y + 40 + rand(-6, 6), z, Math.cos(a) * s, rand(-1, 4), Math.sin(a) * s, rand(8, 14), 1, rand(0.35, 0.6), 0.1, 0.9, rand(2, 5), 2.5, 0);
    fx.norm.spawn(x, y + 42, z, Math.cos(a) * s * 1.4, rand(-1, 3), Math.sin(a) * s * 1.4, rand(8, 14), 0.3, 0.27, 0.25, 0.8, rand(10, 18), 3, -0.15);
  }
  explosion(x, y, z, 4);
  for (let k = 0; k < 10; k++) scorchDecal(x + rand(-14, 14), z + rand(-14, 14), rand(6, 12));
}

// Rayon (laser) : cylindre lumineux temporaire
export function beam(ax, ay, az, bx, by, bz, t = 0.15, color = 0xff4030, w = 0.5) {
  const THREE = G.THREE, len = Math.hypot(bx - ax, by - ay, bz - az);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(w, w, len, 6, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  m.lookAt(bx, by, bz); m.rotateX(Math.PI / 2);
  G.scene.add(m); fx.beams.push({ m, t });
}

export function smokePuff(x, y, z, s = 1, dark = 0.15) {
  fx.norm.spawn(x, y, z, rand(-0.5, 0.5), rand(1.5, 3), rand(-0.5, 0.5), rand(1.5, 2.5) * s, dark, dark, dark, 0.55, rand(2, 4), 3, -0.3);
}
export function fireBurst(x, y, z, s = 1) {
  fx.add.spawn(x + rand(-0.5, 0.5) * s, y, z + rand(-0.5, 0.5) * s, rand(-0.4, 0.4), rand(2, 4), rand(-0.4, 0.4), rand(1.2, 2) * s, 1, rand(0.35, 0.6), 0.08, 0.9, rand(0.4, 0.8), 0.4, -1);
}
export function dust(x, y, z, s = 1) {
  fx.norm.spawn(x, y, z, rand(-1, 1), rand(0.5, 1.5), rand(-1, 1), rand(1, 2) * s, 0.55, 0.5, 0.42, 0.35, rand(1, 2), 2.5, 0);
}
export function muzzle(x, y, z, s = 1) {
  fx.add.spawn(x, y, z, 0, 0, 0, 1.2 * s, 1, 0.85, 0.4, 1, 0.06, 1.3);
}
export function bloodSpray(x, y, z, n = 10, dx = 0, dz = 0) {
  if (!G.opts.gore) return;
  for (let i = 0; i < n; i++) {
    fx.norm.spawn(x, y, z, dx * rand(1, 5) + rand(-2.5, 2.5), rand(1, 5), dz * rand(1, 5) + rand(-2.5, 2.5), rand(0.25, 0.55), rand(0.35, 0.55), 0.02, 0.02, 1, rand(0.5, 1), 1, 18);
  }
}

export function bloodDecal(x, z, r = 1) {
  if (!G.opts.gore) return;
  const THREE = G.THREE, T = G.terrain;
  for (let k = 0; k < 3; k++) {
    const m = new THREE.Mesh(fx.decalGeo, fx.bloodMat[k % 3]);
    const ox = rand(-0.6, 0.6) * r, oz = rand(-0.6, 0.6) * r;
    m.rotation.x = -Math.PI / 2; m.rotation.z = rand(0, 6);
    m.scale.set(r * rand(0.5, 1.1), r * rand(0.4, 1), 1);
    m.position.set(x + ox, T.height(x + ox, z + oz) + 0.06, z + oz);
    G.scene.add(m); fx.decals.push({ m, t: 90 });
  }
  trimDecals();
}
function scorchDecal(x, z, r) {
  const T = G.terrain;
  const m = new G.THREE.Mesh(fx.decalGeo, fx.scorchMat);
  m.rotation.x = -Math.PI / 2; m.rotation.z = rand(0, 6); m.scale.set(r, r * rand(0.8, 1), 1);
  m.position.set(x, T.height(x, z) + 0.07, z);
  G.scene.add(m); fx.decals.push({ m, t: 60 });
  trimDecals();
}
function trimDecals() {
  while (fx.decals.length > 400) { const d = fx.decals.shift(); G.scene.remove(d.m); }
}

export function tracer(ax, ay, az, bx, by, bz, color = [1, 0.85, 0.45]) {
  fx.tracers.list.push({ a: [ax, ay, az], b: [bx, by, bz], c: color, t: 0.07, m: 0.07 });
}

// Corps physique : un objet qui vole, rebondit puis se pose (débris, membres, tourelles).
export function throwBody(obj, vx, vy, vz, spin = 6, opts = {}) {
  if (!obj.parent) G.scene.add(obj);
  const w = opts.spinY ? new G.THREE.Vector3(rand(-0.5, 0.5), opts.spinY, rand(-0.5, 0.5)) : new G.THREE.Vector3(rand(-spin, spin), rand(-spin, spin), rand(-spin, spin));
  fx.bodies.push({ obj, v: new G.THREE.Vector3(vx, vy, vz), w,
    r: opts.r ?? 0.3, settled: false, life: opts.life ?? 120, bleed: !!opts.bleed, smoke: opts.smoke || 0, age: 0, onLand: opts.onLand });
  if (fx.bodies.length > 900) {
    const i = fx.bodies.findIndex(b => b.settled);
    if (i >= 0) { const b = fx.bodies.splice(i, 1)[0]; disposeObj(b.obj); }
  }
}

export function addEmitter(x, y, z, life, kind = 'fire', s = 1) {
  fx.emitters.push({ x, y, z, life, kind, s, acc: 0 });
}

function disposeObj(o) {
  o.parent?.remove(o);
  o.traverse?.(c => { if (c.geometry && !c.geometry.userData.shared) c.geometry.dispose(); });
}

export function updateEffects(dt) {
  fx.add.update(dt); fx.norm.update(dt);
  const T = G.terrain;
  // corps
  for (let i = fx.bodies.length - 1; i >= 0; i--) {
    const b = fx.bodies[i];
    b.age += dt;
    if (b.age > b.life) {
      b.obj.position.y -= dt * 0.4;
      if (b.age > b.life + 4) { disposeObj(b.obj); fx.bodies.splice(i, 1); }
      continue;
    }
    if (b.settled) continue;
    const o = b.obj;
    b.v.y -= 24 * dt;
    o.position.addScaledVector(b.v, dt);
    o.rotation.x += b.w.x * dt; o.rotation.y += b.w.y * dt; o.rotation.z += b.w.z * dt;
    if (b.bleed && Math.random() < 0.5) bloodSpray(o.position.x, o.position.y, o.position.z, 1);
    if (b.smoke && Math.random() < b.smoke) smokePuff(o.position.x, o.position.y, o.position.z, 0.6, 0.2);
    const gy = T.height(o.position.x, o.position.z) + b.r;
    if (o.position.y < gy) {
      o.position.y = gy;
      if (b.onLand) { const f = b.onLand; b.onLand = null; f(o); b.smoke = 0; }
      if (b.bleed) { bloodDecal(o.position.x, o.position.z, 0.5); b.bleed = false; }
      if (Math.abs(b.v.y) > 3) dust(o.position.x, gy, o.position.z, 0.6);
      b.v.y *= -0.25; b.v.x *= 0.55; b.v.z *= 0.55; b.w.multiplyScalar(0.5);
      if (b.v.lengthSq() < 1.2) b.settled = true;
    }
  }
  for (let i = fx.beams.length - 1; i >= 0; i--) {
    const b = fx.beams[i]; b.t -= dt; b.m.material.opacity = Math.max(0, b.t * 5);
    if (b.t <= 0) { G.scene.remove(b.m); b.m.geometry.dispose(); fx.beams.splice(i, 1); }
  }
  // décals
  for (let i = fx.decals.length - 1; i >= 0; i--) {
    const d = fx.decals[i]; d.t -= dt;
    if (d.t < 0) { G.scene.remove(d.m); fx.decals.splice(i, 1); }
  }
  // émetteurs (feu/fumée persistants)
  for (let i = fx.emitters.length - 1; i >= 0; i--) {
    const e = fx.emitters[i]; e.life -= dt; e.acc += dt;
    if (e.life <= 0) { fx.emitters.splice(i, 1); continue; }
    while (e.acc > 0.08) {
      e.acc -= 0.08;
      if (e.kind === 'fire') { fireBurst(e.x, e.y, e.z, e.s); if (Math.random() < 0.5) smokePuff(e.x, e.y + 1.5, e.z, e.s, 0.1); }
      else smokePuff(e.x, e.y, e.z, e.s, 0.18);
    }
  }
  // traçantes
  const tr = fx.tracers; let n = 0;
  for (let i = tr.list.length - 1; i >= 0; i--) {
    const t = tr.list[i]; t.t -= dt;
    if (t.t <= 0 || n >= tr.cap) { tr.list.splice(i, 1); continue; }
    const k = t.t / t.m;
    tr.tp.set(t.a, n * 6); tr.tp.set(t.b, n * 6 + 3);
    tr.tc.set([t.c[0] * k, t.c[1] * k, t.c[2] * k], n * 6); tr.tc.set([t.c[0] * k, t.c[1] * k, t.c[2] * k], n * 6 + 3);
    n++;
  }
  tr.tg.setDrawRange(0, n * 2);
  tr.tg.attributes.position.needsUpdate = true; tr.tg.attributes.color.needsUpdate = true;
}

// Une explosion relance les débris et corps proches (et les remet au sol après un cratère).
export function kickBodies(x, z, r, force) {
  for (const b of fx.bodies) {
    const o = b.obj, d = Math.hypot(o.position.x - x, o.position.z - z);
    if (d > r) continue;
    const k = (1 - d / r) * force;
    b.v.set((o.position.x - x) / (d + 0.5) * k, k * rand(0.6, 1.2), (o.position.z - z) / (d + 0.5) * k);
    b.settled = false;
  }
}

// ---------- Traces au sol (chenilles, pas) : anneau d'instances qui s'estompent ----------
let tracks;
export function initTracks() {
  const THREE = G.THREE, cap = 9000;
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const birth = new THREE.InstancedBufferAttribute(new Float32Array(cap).fill(-1e9), 1);
  const life = new THREE.InstancedBufferAttribute(new Float32Array(cap).fill(1), 1);
  geo.setAttribute('birth', birth); geo.setAttribute('life', life);
  const snow = G.terrain.pal.grassA[0] > 0.6;
  const m = new THREE.MeshBasicMaterial({ color: snow ? 0x4a4842 : 0x1c1712, transparent: true, opacity: snow ? 0.55 : 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  const uTime = { value: 0 };
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'attribute float birth; attribute float life; uniform float uTime; varying float vFade;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFade = clamp(1.0 - (uTime - birth) / life, 0.0, 1.0);');
    sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= vFade;\n#include <opaque_fragment>');
  };
  m.userData.key = 'tracks';
  patchMaterial(m);
  m.customProgramCacheKey = () => 'tracks-fow';
  const mesh = new THREE.InstancedMesh(geo, m, cap);
  mesh.frustumCulled = false; mesh.renderOrder = 1;
  const z = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < cap; i++) mesh.setMatrixAt(i, z);
  G.scene.add(mesh);
  tracks = { mesh, birth, life, uTime, cap, i: 0, m4: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3() };
}
export function addTrack(x, z, heading, w, l, lifeS) {
  if (!tracks) return;
  const T = G.terrain, t = tracks, i = t.i;
  t.i = (t.i + 1) % t.cap;
  const y = T.height(x, z) + 0.05;
  if (y < T.waterLevel) return;
  // incliner selon la pente
  const dx = (T.height(x + 0.6, z) - T.height(x - 0.6, z)) / 1.2, dz = (T.height(x, z + 0.6) - T.height(x, z - 0.6)) / 1.2;
  t.e.set(Math.atan(dz), heading, -Math.atan(dx), 'YXZ');
  t.q.setFromEuler(t.e); t.p.set(x, y, z); t.s.set(w, 1, l);
  t.m4.compose(t.p, t.q, t.s);
  t.mesh.setMatrixAt(i, t.m4);
  t.birth.array[i] = G.time; t.life.array[i] = lifeS;
  t.mesh.instanceMatrix.needsUpdate = true; t.birth.needsUpdate = true; t.life.needsUpdate = true;
}
export function updateTracks() { if (tracks) tracks.uTime.value = G.time; }
