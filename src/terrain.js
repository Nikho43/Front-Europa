// Terrain : relief procédural, couleurs, lacs, routes, forêts, cratères, grille de navigation.
import { G, rand, clamp } from './state.js';
import { makeNoise } from './noise.js';

const PALETTES = {
  summer: { grassA: [0.31, 0.47, 0.19], grassB: [0.45, 0.56, 0.23], dirt: [0.48, 0.39, 0.27], rock: [0.47, 0.45, 0.42], sand: [0.70, 0.64, 0.46], canopy: [0x3f6b2a, 0x4d7a30, 0x2f5a25], water: 0x3b6a80 },
  autumn: { grassA: [0.37, 0.38, 0.17], grassB: [0.48, 0.40, 0.18], dirt: [0.40, 0.31, 0.21], rock: [0.42, 0.41, 0.39], sand: [0.55, 0.50, 0.38], canopy: [0xa0521d, 0xc27c22, 0x6b6a2a], water: 0x3c5560 },
  winter: { grassA: [0.88, 0.91, 0.94], grassB: [0.80, 0.84, 0.88], dirt: [0.62, 0.62, 0.62], rock: [0.52, 0.54, 0.57], sand: [0.75, 0.77, 0.80], canopy: [0x2c4a33, 0x34553a, 0x27402d], water: 0x5c7c8c },
};

export function createTerrain(size, groundType, seed) {
  const THREE = G.THREE;
  const N = makeNoise(seed);
  const res = Math.round(size / 2);           // 2 unités par cellule
  const step = size / res;
  const vpr = res + 1;
  const half = size / 2;
  const H = new Float32Array(vpr * vpr);
  const pal = PALETTES[groundType];
  const waterLevel = -1.2;

  // Bases : 3 positions sur un cercle ; village au centre.
  const baseR = size * 0.34;
  const a0 = rand(0, Math.PI * 2);
  const bases = [0, 1, 2].map(i => {
    const a = a0 + (i * Math.PI * 2) / 3;
    return { x: Math.cos(a) * baseR, z: Math.sin(a) * baseR, a };
  });
  const village = { x: rand(-8, 8), z: rand(-8, 8) };
  const flats = [
    ...bases.map(b => ({ x: b.x, z: b.z, r: 34, h: 2 })),
    { x: village.x, z: village.z, r: 30, h: 1.5 },
  ];
  // Routes : chaque base vers le village + un anneau entre bases
  const roads = bases.map(b => [b.x, b.z, village.x, village.z]);
  for (let i = 0; i < 3; i++) { const p = bases[i], q = bases[(i + 1) % 3]; roads.push([p.x * 0.8, p.z * 0.8, q.x * 0.8, q.z * 0.8]); }
  const segDist = (x, z, s) => {
    const [ax, az, bx, bz] = s, dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    return Math.hypot(x - ax - dx * t, z - az - dz * t);
  };
  const roadDist = (x, z) => Math.min(...roads.map(s => segDist(x, z, s)));

  const rawHeight = (x, z) => {
    let h = N.fbm(x * 0.009 + 10, z * 0.009 - 4, 5) * 16;
    h += Math.abs(N.fbm(x * 0.02 + 3, z * 0.02 + 9, 3)) * 7 - 2;
    const edge = Math.max(Math.abs(x), Math.abs(z)) / half;     // bords plus montagneux
    h += Math.max(0, edge - 0.82) * 60;
    return h;
  };
  for (let j = 0; j < vpr; j++) for (let i = 0; i < vpr; i++) {
    const x = -half + i * step, z = -half + j * step;
    let h = rawHeight(x, z);
    for (const f of flats) {
      const d = Math.hypot(x - f.x, z - f.z);
      const t = clamp((d - f.r) / 22, 0, 1);
      const s = t * t * (3 - 2 * t);
      h = f.h * (1 - s) + h * s;
    }
    const rd = roadDist(x, z);
    if (rd < 8) { const t = rd / 8; h = h * t + Math.max(h, 0.5) * (1 - t) * 0.9 + h * (1 - t) * 0.1; }
    H[j * vpr + i] = h;
  }

  // Géométrie
  const geo = new THREE.PlaneGeometry(size, size, res, res);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const baseCol = new Float32Array(pos.count * 3);
  const scorch = new Float32Array(pos.count);
  for (let k = 0; k < pos.count; k++) pos.setY(k, H[k]);
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k), h = H[k];
    const slope = 1 - nrm.getY(k);
    const g = N.n2(x * 0.08, z * 0.08) * 0.5 + 0.5;
    let c = mix(pal.grassA, pal.grassB, g);
    if (h < waterLevel + 0.8) c = mix(c, pal.sand, clamp((waterLevel + 0.8 - h) / 0.8, 0, 1));
    if (slope > 0.12) c = mix(c, pal.rock, clamp((slope - 0.12) * 5, 0, 1));
    const rd = roadDist(x, z);
    if (rd < 3.2) c = mix(c, pal.dirt, clamp((3.2 - rd) / 1.5, 0, 1) * 0.9);
    for (const f of flats.slice(0, 3)) {
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < 26) c = mix(c, pal.dirt, clamp((26 - d) / 10, 0, 0.55) * (0.6 + 0.4 * g));
    }
    baseCol.set(c, k * 3); col.set(c, k * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  G.scene.add(mesh);

  // Eau
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(size * 1.2, size * 1.2),
    new THREE.MeshPhongMaterial({ color: pal.water, transparent: true, opacity: 0.8, shininess: 90, specular: 0x99aabb }),
  );
  water.rotation.x = -Math.PI / 2; water.position.y = waterLevel;
  G.scene.add(water);

  const T = {
    size, half, res, step, vpr, H, mesh, geo, waterLevel, bases, village, roads, pal,
    roadDist, dirty: false,
    height(x, z) {
      const fx = clamp((x + half) / step, 0, res - 0.001), fz = clamp((z + half) / step, 0, res - 0.001);
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
      const a = H[j * vpr + i], b = H[j * vpr + i + 1], c = H[(j + 1) * vpr + i], d = H[(j + 1) * vpr + i + 1];
      return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
    },
    groundY(x, z) { return Math.max(this.height(x, z), waterLevel - 0.3); },
    inside(x, z, m = 4) { return Math.abs(x) < half - m && Math.abs(z) < half - m; },
    crater(x, z, r, depth) {
      const i0 = Math.max(0, Math.floor((x - r * 1.4 + half) / step)), i1 = Math.min(res, Math.ceil((x + r * 1.4 + half) / step));
      const j0 = Math.max(0, Math.floor((z - r * 1.4 + half) / step)), j1 = Math.min(res, Math.ceil((z + r * 1.4 + half) / step));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * vpr + i, vx = -half + i * step, vz = -half + j * step;
        const d = Math.hypot(vx - x, vz - z) / r;
        if (d > 1.4) continue;
        const dh = -depth * Math.max(0, 1 - d * d) + depth * 0.3 * Math.exp(-(((d - 1) / 0.22) ** 2));
        H[k] += dh; pos.setY(k, H[k]);
        const s = clamp((1.15 - d) * 1.2, 0, 1) * 0.85;
        scorch[k] = Math.max(scorch[k], s);
        const sc = scorch[k];
        col[k * 3] = baseCol[k * 3] * (1 - sc) + 0.16 * sc;
        col[k * 3 + 1] = baseCol[k * 3 + 1] * (1 - sc) + 0.13 * sc;
        col[k * 3 + 2] = baseCol[k * 3 + 2] * (1 - sc) + 0.11 * sc;
      }
      this.dirty = true;
    },
    update() {
      if (!this.dirty) return;
      this.dirty = false;
      pos.needsUpdate = true; geo.attributes.color.needsUpdate = true;
      geo.computeVertexNormals();
    },
  };

  // Grille de navigation (cellule = step)
  const blocked = new Uint8Array(res * res);   // 1 = statique (eau/pente)
  const occ = new Uint16Array(res * res);      // compteur de bâtiments
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const cx = -half + (i + 0.5) * step, cz = -half + (j + 0.5) * step;
    const h = T.height(cx, cz);
    const sl = Math.max(Math.abs(T.height(cx + 1, cz) - T.height(cx - 1, cz)), Math.abs(T.height(cx, cz + 1) - T.height(cx, cz - 1))) / 2;
    if (h < waterLevel + 0.15 || sl > 0.85 || !T.inside(cx, cz, 3)) blocked[j * res + i] = 1;
  }
  T.grid = { res, step, blocked, occ };
  T.cellOf = (x, z) => [clamp(Math.floor((x + half) / step), 0, res - 1), clamp(Math.floor((z + half) / step), 0, res - 1)];
  T.cellCenter = (i, j) => [-half + (i + 0.5) * step, -half + (j + 0.5) * step];
  T.walkable = (i, j) => i >= 0 && j >= 0 && i < res && j < res && !blocked[j * res + i] && !occ[j * res + i];
  T.mark = (x, z, w, d, delta) => {
    const [i0, j0] = T.cellOf(x - w / 2, z - d / 2), [i1, j1] = T.cellOf(x + w / 2 - 0.01, z + d / 2 - 0.01);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) occ[j * res + i] += delta;
  };
  T.areaFree = (x, z, w, d) => {
    const [i0, j0] = T.cellOf(x - w / 2, z - d / 2), [i1, j1] = T.cellOf(x + w / 2 - 0.01, z + d / 2 - 0.01);
    if (!T.inside(x, z, Math.max(w, d) / 2 + 3)) return false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (blocked[j * res + i] || occ[j * res + i]) return false;
    return true;
  };

  // Pétrole : 2 près de chaque base + 4 au milieu
  G.oil = [];
  for (const b of bases) {
    for (let k = 0; k < 2; k++) {
      const a = b.a + Math.PI + (k ? 0.75 : -0.75) + rand(-0.2, 0.2);
      G.oil.push({ x: b.x + Math.cos(a) * 24, z: b.z + Math.sin(a) * 24, taken: null });
    }
  }
  for (let k = 0; k < 4; k++) {
    for (let tries = 0; tries < 40; tries++) {
      const a = rand(0, Math.PI * 2), r = rand(36, size * 0.25);
      const x = village.x + Math.cos(a) * r, z = village.z + Math.sin(a) * r;
      if (T.height(x, z) > waterLevel + 0.6 && G.oil.every(o => Math.hypot(o.x - x, o.z - z) > 24)) { G.oil.push({ x, z, taken: null }); break; }
    }
  }
  for (const o of G.oil) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(3.2, 20), new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.85, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(o.x, T.height(o.x, o.z) + 0.08, o.z);
    G.scene.add(m); o.mark = m;
  }

  T.trees = createForest(T, N, pal, groundType);
  G.terrain = T;
  return T;
}

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

// Forêt instanciée ; les arbres tombent et brûlent sous les explosions.
function createForest(T, N, pal, groundType) {
  const THREE = G.THREE;
  const list = [];
  const count = Math.round(T.size * T.size / 55);
  for (let n = 0; n < count * 4 && list.length < count; n++) {
    const x = rand(-T.half + 6, T.half - 6), z = rand(-T.half + 6, T.half - 6);
    const dens = N.fbm(x * 0.015 + 50, z * 0.015 + 50, 3);
    if (dens < 0.08 && Math.random() > 0.04) continue;
    const h = T.height(x, z);
    if (h < T.waterLevel + 0.6) continue;
    if (T.roadDist(x, z) < 5) continue;
    if (T.bases.some(b => Math.hypot(b.x - x, b.z - z) < 40)) continue;
    if (Math.hypot(T.village.x - x, T.village.z - z) < 32) continue;
    if (G.oil.some(o => Math.hypot(o.x - x, o.z - z) < 7)) continue;
    const pine = groundType === 'winter' || Math.random() < 0.4;
    list.push({ x, z, s: rand(0.8, 1.35), r: rand(0, 6.28), pine, fall: 0, fallT: 0, ax: 0, az: 0, burnt: false });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.2, 5); trunkGeo.translate(0, 1.1, 0);
  const pineGeo = new THREE.ConeGeometry(1.5, 4.5, 6); pineGeo.translate(0, 3.9, 0);
  const leafGeo = new THREE.IcosahedronGeometry(1.7, 0); leafGeo.translate(0, 3.4, 0);
  const pines = list.filter(t => t.pine), leafs = list.filter(t => !t.pine);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x5a4030 }), list.length);
  const pm = new THREE.InstancedMesh(pineGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), Math.max(1, pines.length));
  const lm = new THREE.InstancedMesh(leafGeo, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), Math.max(1, leafs.length));
  for (const m of [trunks, pm, lm]) { m.castShadow = true; m.receiveShadow = false; G.scene.add(m); }
  pm.count = pines.length; lm.count = leafs.length;
  const c = new THREE.Color();
  const snowy = groundType === 'winter';
  list.forEach((t, i) => { t.ti = i; });
  pines.forEach((t, i) => { t.mi = i; t.mesh = pm; c.setHex(snowy ? 0x8fa79a : pal.canopy[2]); c.offsetHSL(0, 0, rand(-0.04, 0.04)); pm.setColorAt(i, c); });
  leafs.forEach((t, i) => { t.mi = i; t.mesh = lm; c.setHex(pal.canopy[i % 2]); c.offsetHSL(rand(-0.02, 0.02), 0, rand(-0.05, 0.05)); lm.setColorAt(i, c); });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const setM = t => {
    const y = T.height(t.x, t.z) - 0.1;
    // inclinaison autour de l'axe horizontal (ax, az)
    const axis = new THREE.Vector3(t.az, 0, -t.ax).normalize();
    if (t.fall > 0 && axis.lengthSq() > 0) q.setFromAxisAngle(axis, t.fall); else q.identity();
    const qr = new THREE.Quaternion().setFromEuler(e.set(0, t.r, 0));
    q.multiply(qr);
    p.set(t.x, y, t.z); sc.setScalar(t.s);
    m4.compose(p, q, sc);
    trunks.setMatrixAt(t.ti, m4); t.mesh.setMatrixAt(t.mi, m4);
  };
  list.forEach(setM);
  for (const m of [trunks, pm, lm]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }

  const falling = new Set();
  return {
    list,
    blast(x, z, r) {
      for (const t of list) {
        const d = Math.hypot(t.x - x, t.z - z);
        if (d > r) continue;
        if (!t.burnt && d < r * 0.7) {
          t.burnt = true;
          t.mesh.setColorAt(t.mi, c.setHex(0x2a2622)); t.mesh.instanceColor.needsUpdate = true;
        }
        if (t.fallT === 0 && d < r * 0.85) {
          t.ax = (t.x - x) || 0.1; t.az = (t.z - z) || 0.1;
          t.fallT = rand(1.35, 1.55); falling.add(t);
        }
      }
    },
    crush(x, z, r) {      // un char écrase les arbres
      for (const t of list) if (t.fallT === 0 && Math.abs(t.x - x) < r && Math.abs(t.z - z) < r && Math.hypot(t.x - x, t.z - z) < r) {
        t.ax = rand(-1, 1); t.az = rand(-1, 1); t.fallT = rand(1.4, 1.55); falling.add(t);
      }
    },
    update(dt) {
      if (!falling.size) return;
      for (const t of falling) {
        t.fall += dt * (0.3 + t.fall * 2.2);
        if (t.fall >= t.fallT) { t.fall = t.fallT; falling.delete(t); }
        setM(t);
      }
      trunks.instanceMatrix.needsUpdate = true; pm.instanceMatrix.needsUpdate = true; lm.instanceMatrix.needsUpdate = true;
    },
    refreshHeights() { /* les arbres suivent le sol après cratère */ },
  };
}
