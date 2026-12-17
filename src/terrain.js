// Terrain : relief procédural, couleurs, lacs, routes, forêts, cratères, grille de navigation.
import { G, rand, clamp } from './state.js';
import { makeNoise } from './noise.js';
import { patchMaterial } from './fow.js';

const PALETTES = {
  // Palettes ternes, style plaine d'Europe de l'Est
  summer: { grassA: [0.25, 0.29, 0.17], grassB: [0.33, 0.34, 0.21], dirt: [0.31, 0.26, 0.20], rock: [0.36, 0.35, 0.33], sand: [0.42, 0.39, 0.31], canopy: [0x4a5c3a, 0x56603c, 0x3c4a32], water: 0x3e4f54 },
  autumn: { grassA: [0.31, 0.28, 0.17], grassB: [0.37, 0.31, 0.19], dirt: [0.27, 0.21, 0.16], rock: [0.34, 0.33, 0.31], sand: [0.38, 0.34, 0.27], canopy: [0x7a5a38, 0x8a683c, 0x5e5a38], water: 0x3a484b },
  winter: { grassA: [0.70, 0.71, 0.72], grassB: [0.62, 0.63, 0.64], dirt: [0.38, 0.36, 0.33], rock: [0.40, 0.41, 0.42], sand: [0.58, 0.58, 0.57], canopy: [0x34453a, 0x3c4e40, 0x2e3c33], water: 0x4a5a60 },
};

export function createTerrain(size, groundType, seed, extraVillages = 0, nBases = 3) {
  const THREE = G.THREE;
  const N = makeNoise(seed);
  const res = Math.round(size / (size > 1000 ? 2.5 : 2));   // 2 unités par cellule (2,5 sur la très grande carte)
  const step = size / res;
  const vpr = res + 1;
  const half = size / 2;
  const H = new Float32Array(vpr * vpr);
  const pal = PALETTES[groundType];
  const waterLevel = -1.2;

  // Bases : 3 positions sur un cercle ; village au centre.
  const baseR = size * (size > 300 ? 0.37 : 0.34);
  const a0 = rand(0, Math.PI * 2);
  const bases = Array.from({ length: nBases }, (_, i) => {
    const a = a0 + (i * Math.PI * 2) / nBases;
    return { x: Math.cos(a) * baseR, z: Math.sin(a) * baseR, a };
  });
  const village = { x: rand(-8, 8), z: rand(-8, 8), size: 1 };
  // Rivière en anneau entre les bases et le centre, élargie en lacs entre les bases (cartes moyennes et grandes)
  const river = size >= 400 ? { R: baseR - 46, ph: rand(0, 6.28) } : null;
  const riverD = (x, z) => {
    if (!river) return 1e9;
    const th = Math.atan2(z, x), r = Math.hypot(x, z);
    const R = river.R + Math.sin(3 * th + river.ph) * 6 + Math.sin(7 * th) * 2.5;
    const w = 8 + 16 * Math.max(0, -Math.cos(nBases * (th - a0))) ** 3;
    return { d: Math.abs(r - R), w };
  };
  const rawHeight = (x, z) => {
    let h = N.fbm(x * 0.009 + 10, z * 0.009 - 4, 5) * 16;
    h += Math.abs(N.fbm(x * 0.02 + 3, z * 0.02 + 9, 3)) * 7 - 2 + 3.6;
    const edge = Math.max(Math.abs(x), Math.abs(z)) / half;     // bords plus montagneux
    h += Math.max(0, edge - 0.82) * 60;
    return h;
  };
  // Villages secondaires : loin des bases et des autres villages, hors de l'eau
  const villages = [village];
  for (let k = 0; k < extraVillages; k++) {
    for (let t = 0; t < 200; t++) {
      const x = rand(-half * 0.78, half * 0.78), z = rand(-half * 0.78, half * 0.78);
      if (bases.some(b => Math.hypot(b.x - x, b.z - z) < size * 0.16)) continue;
      if (villages.some(v => Math.hypot(v.x - x, v.z - z) < size * 0.2)) continue;
      if (river && riverD(x, z).d < 48) continue;
      if (rawHeight(x, z) < waterLevel + 1.5 || rawHeight(x, z) > 9) continue;
      villages.push({ x, z, size: rand(0.5, 0.85) });
      break;
    }
  }
  const flats = [
    ...bases.map(b => ({ x: b.x, z: b.z, r: 34, h: 2 })),
    ...villages.map(v => ({ x: v.x, z: v.z, r: 30 * Math.sqrt(v.size), h: v === village ? 1.5 : Math.max(1.2, rawHeight(v.x, v.z) * 0.6) })),
  ];
  // Routes : chaque base vers le village central, un anneau entre bases, chaque village vers son plus proche voisin
  const roads = bases.map(b => [b.x, b.z, village.x, village.z]);
  for (let i = 0; i < nBases; i++) { const p = bases[i], q = bases[(i + 1) % nBases]; roads.push([p.x * 0.8, p.z * 0.8, q.x * 0.8, q.z * 0.8]); }
  for (const v of villages.slice(1)) {
    const others = [...villages.filter(o => o !== v), ...bases].sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z));
    for (const o of others.slice(0, 2)) roads.push([v.x, v.z, o.x, o.z]);
  }
  const segDist = (x, z, s) => {
    const [ax, az, bx, bz] = s, dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    return Math.hypot(x - ax - dx * t, z - az - dz * t);
  };
  const roadDist = (x, z) => { let m = Infinity; for (const s of roads) { const d = segDist(x, z, s); if (d < m) m = d; } return m; };

  for (let j = 0; j < vpr; j++) for (let i = 0; i < vpr; i++) {
    const x = -half + i * step, z = -half + j * step;
    let h = rawHeight(x, z);
    for (const f of flats) {
      const d = Math.hypot(x - f.x, z - f.z);
      if (d > f.r + 22) continue;
      const t = clamp((d - f.r) / 22, 0, 1);
      const s = t * t * (3 - 2 * t);
      h = f.h * (1 - s) + h * s;
    }
    const rd = roadDist(x, z);
    if (rd < 8) { const t = rd / 8; h = h * t + Math.max(h, 0.5) * (1 - t) * 0.9 + h * (1 - t) * 0.1; }
    if (river) {
      const { d, w } = riverD(x, z);
      if (d < w + 8) { const t = clamp((d - w * 0.55) / (w * 0.45 + 8), 0, 1), s = t * t * (3 - 2 * t); h = Math.min(h, (waterLevel - 3.4) * (1 - s) + h * s); }
    }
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
  const nrm = geo.attributes.normal;
  // normales calculées directement depuis la grille de hauteurs (rapide, et partiellement après un cratère)
  const calcNormals = (j0, j1) => {
    const na = nrm.array;
    for (let j = j0; j <= j1; j++) for (let i = 0; i < vpr; i++) {
      const k = j * vpr + i;
      const hl = H[j * vpr + Math.max(0, i - 1)], hr = H[j * vpr + Math.min(res, i + 1)];
      const hu = H[Math.max(0, j - 1) * vpr + i], hd = H[Math.min(res, j + 1) * vpr + i];
      let nx = hl - hr, ny = 2 * step, nz = hu - hd;
      const l = Math.hypot(nx, ny, nz); na[k * 3] = nx / l; na[k * 3 + 1] = ny / l; na[k * 3 + 2] = nz / l;
    }
  };
  calcNormals(0, res);
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k), h = H[k];
    const slope = 1 - nrm.getY(k);
    const g = N.n2(x * 0.08, z * 0.08) * 0.5 + 0.5;
    let c = mix(pal.grassA, pal.grassB, g);
    if (h < waterLevel + 0.8) c = mix(c, pal.sand, clamp((waterLevel + 0.8 - h) / 0.8, 0, 1));
    if (slope > 0.12) c = mix(c, pal.rock, clamp((slope - 0.12) * 5, 0, 1));
    const rd = roadDist(x, z);
    if (rd < 3.6) c = mix(c, pal.dirt, clamp((3.6 - rd) / 1.5, 0, 1) * 0.9);
    for (const f of flats.slice(0, 3)) {
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < 26) c = mix(c, pal.dirt, clamp((26 - d) / 10, 0, 0.55) * (0.6 + 0.4 * g));
    }
    baseCol.set(c, k * 3); col.set(c, k * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  // détail du sol : texture procédurale (brins, cailloux, mottes) à deux échelles pour casser l'aspect uni
  const detail = groundDetailTexture(THREE);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.detailTex = { value: detail };
    sh.fragmentShader = 'uniform sampler2D detailTex;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec2 wp = vFowXZ;
        float d1 = texture2D(detailTex, wp / 7.0).r;
        float d2 = texture2D(detailTex, wp / 31.0 + 0.37).g;
        float d3 = texture2D(detailTex, wp / 173.0 + 0.71).b;
        float k = (d1 - 0.5) * 0.7 + (d2 - 0.5) * 0.55 + (d3 - 0.5) * 0.6;
        diffuseColor.rgb *= 1.0 + k;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 1.0, 0.86), smoothstep(0.55, 0.8, d2) * 0.5);
      }`);
  };
  patchMaterial(mat);
  mat.customProgramCacheKey = () => 'terrain-fow';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  G.scene.add(mesh);

  // Eau
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(size * 1.2, size * 1.2),
    patchMaterial(new THREE.MeshPhongMaterial({ color: pal.water, transparent: true, opacity: 0.88, shininess: 60, specular: 0x55606a })),
  );
  water.rotation.x = -Math.PI / 2; water.position.y = waterLevel;
  G.scene.add(water);

  const T = {
    size, half, res, step, vpr, H, mesh, geo, waterLevel, bases, village, villages, roads, pal,
    roadDist, dirty: false, dj0: 1e9, dj1: -1,
    height(x, z) {
      const fx = clamp((x + half) / step, 0, res - 0.001), fz = clamp((z + half) / step, 0, res - 0.001);
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
      const a = H[j * vpr + i], b = H[j * vpr + i + 1], c = H[(j + 1) * vpr + i], d = H[(j + 1) * vpr + i + 1];
      return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
    },
    groundY(x, z) {
      const h = Math.max(this.height(x, z), waterLevel - 0.3);
      if (!this.deck) return h;
      const k = this.cellIdx(x, z); return this.deck[k] ? Math.max(h, this.deck[k]) : h;
    },
    inside(x, z, m = 4) { return Math.abs(x) < half - m && Math.abs(z) < half - m; },
    // nivelle le sol à la hauteur y sous un rectangle, avec un talus de m unités autour
    flatten(x, z, w, d, y, m = 4) {
      const i0 = Math.max(0, Math.floor((x - w / 2 - m + half) / step)), i1 = Math.min(res, Math.ceil((x + w / 2 + m + half) / step));
      const j0 = Math.max(0, Math.floor((z - d / 2 - m + half) / step)), j1 = Math.min(res, Math.ceil((z + d / 2 + m + half) / step));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * vpr + i, vx = -half + i * step, vz = -half + j * step;
        const o = Math.max(Math.abs(vx - x) - w / 2, Math.abs(vz - z) - d / 2, 0);
        if (o >= m) continue;
        let t = 1 - o / m; t = t * t * (3 - 2 * t);
        H[k] = H[k] * (1 - t) + y * t; pos.setY(k, H[k]);
      }
      this.dirty = true; this.dj0 = Math.min(this.dj0, j0); this.dj1 = Math.max(this.dj1, j1);
      if (this.trees) this.trees.reseat(x, z, Math.max(w, d) / 2 + m + 2);
    },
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
      this.dirty = true; this.dj0 = Math.min(this.dj0, j0); this.dj1 = Math.max(this.dj1, j1);
    },
    update() {
      if (!this.dirty) return;
      this.dirty = false;
      const j0 = Math.max(0, this.dj0 - 1), j1 = Math.min(res, this.dj1 + 1);
      this.dj0 = 1e9; this.dj1 = -1;
      calcNormals(j0, j1);
      const start = j0 * vpr, count = (j1 - j0 + 1) * vpr;
      for (const a of [pos, nrm, geo.attributes.color]) {
        a.clearUpdateRanges(); a.addUpdateRange(start * 3, count * 3); a.needsUpdate = true;
      }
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
  // Ponts : là où une route franchit l'eau. Eau profonde : navigable pour la marine.
  const deck = new Float32Array(res * res), nav = new Uint8Array(res * res);
  const deckH = waterLevel + 2.4;
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const cx = -half + (i + 0.5) * step, cz = -half + (j + 0.5) * step, k = j * res + i;
    const h = T.height(cx, cz);
    if (h < waterLevel - 0.7 && T.inside(cx, cz, 4)) nav[k] = 1;
    if (river && h < waterLevel + 0.15 && roadDist(cx, cz) < 3.6 && riverD(cx, cz).d < riverD(cx, cz).w + 9) { deck[k] = deckH; blocked[k] = 0; }
  }
  T.deck = deck; T.nav = nav;
  T.cellIdx = (x, z) => clamp(Math.floor((z + half) / step), 0, res - 1) * res + clamp(Math.floor((x + half) / step), 0, res - 1);
  T.navigable = (i, j) => i >= 0 && j >= 0 && i < res && j < res && nav[j * res + i] === 1;
  T.isNavXZ = (x, z) => nav[T.cellIdx(x, z)] === 1;
  T.nearestNav = (x, z, maxR = 30) => {
    for (let r = 0; r <= maxR; r += 2) for (let a = 0; a < 6.28; a += r ? 2 / r : 7) {
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (T.inside(px, pz, 4) && T.isNavXZ(px, pz)) return [px, pz];
    }
    return null;
  };
  if (river) buildBridges(T, roads, deckH);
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
  const nOil = 4 + (villages.length - 1) * 2 + Math.round(size / 160);
  for (let k = 0; k < nOil; k++) {
    const v = k < 4 ? village : villages[1 + (k % Math.max(1, villages.length - 1))] || village;
    for (let tries = 0; tries < 40; tries++) {
      const a = rand(0, Math.PI * 2), r = k < 4 + (villages.length - 1) * 2 ? rand(36, Math.min(80, size * 0.25)) : rand(30, size * 0.4);
      const x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r;
      if (!T.inside(x, z, 20) || bases.some(b => Math.hypot(b.x - x, b.z - z) < 50)) continue;
      if (T.height(x, z) > waterLevel + 0.6 && G.oil.every(o => Math.hypot(o.x - x, o.z - z) > 24)) { G.oil.push({ x, z, taken: null }); break; }
    }
  }
  for (const o of G.oil) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(3.2, 20), patchMaterial(new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.85, depthWrite: false })));
    m.rotation.x = -Math.PI / 2; m.position.set(o.x, T.height(o.x, o.z) + 0.08, o.z);
    G.scene.add(m); o.mark = m;
  }

  T.trees = createForest(T, N, pal, groundType);
  G.terrain = T;
  return T;
}

// Tabliers de ponts en béton sur piles, le long des routes qui franchissent l'eau.
function buildBridges(T, roads, deckH) {
  const THREE = G.THREE;
  const mDeck = patchMaterial(new THREE.MeshLambertMaterial({ color: 0x5f5d58 }));
  const mRail = patchMaterial(new THREE.MeshLambertMaterial({ color: 0x3e3d3a }));
  T.bridges = [];
  for (const [ax, az, bx, bz] of roads) {
    const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
    let run = null;
    for (let t = 0; t <= L; t += 1) {
      const x = ax + dx * t, z = az + dz * t, wet = T.height(x, z) < T.waterLevel + 0.15;
      if (wet && !run) run = t;
      if ((!wet || t + 1 > L) && run !== null) {
        const t0 = run - 3, t1 = t + 2, len = t1 - t0, mx = ax + dx * (t0 + len / 2), mz = az + dz * (t0 + len / 2);
        if (T.bridges.some(b => Math.hypot(b.position.x - mx, b.position.z - mz) < 12)) { run = null; continue; }
        const g = new THREE.Group(); g.position.set(mx, 0, mz); g.rotation.y = Math.atan2(dx, dz);
        const deck = new THREE.Mesh(new THREE.BoxGeometry(7, 0.7, len), mDeck); deck.position.y = deckH - 0.35; deck.castShadow = deck.receiveShadow = true; g.add(deck);
        for (const sd of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.8, len), mRail); r.position.set(sd * 3.4, deckH + 0.35, 0); r.castShadow = true; g.add(r); }
        for (let p = -len / 2 + 4; p < len / 2 - 3; p += 7) { const pier = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 1.4), mRail); pier.position.set(0, deckH - 3, p); g.add(pier); }
        G.scene.add(g); T.bridges.push(g);
        run = null;
      }
    }
  }
}

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

// Forêt instanciée ; les arbres tombent et brûlent sous les explosions.
function createForest(T, N, pal, groundType) {
  const THREE = G.THREE;
  const list = [];
  const count = Math.min(26000, Math.round(T.size * T.size / 55));
  for (let n = 0; n < count * 4 && list.length < count; n++) {
    const x = rand(-T.half + 6, T.half - 6), z = rand(-T.half + 6, T.half - 6);
    const dens = N.fbm(x * 0.015 + 50, z * 0.015 + 50, 3);
    if (dens < 0.08 && Math.random() > 0.04) continue;
    const h = T.height(x, z);
    if (h < T.waterLevel + 0.6) continue;
    if (T.roadDist(x, z) < 5) continue;
    if (T.bases.some(b => Math.hypot(b.x - x, b.z - z) < 40)) continue;
    if (T.villages.some(v => Math.hypot(v.x - x, v.z - z) < 32 * Math.sqrt(v.size))) continue;
    if (G.oil.some(o => Math.hypot(o.x - x, o.z - z) < 7)) continue;
    const pine = groundType === 'winter' || Math.random() < 0.4;
    list.push({ x, z, s: rand(0.8, 1.35), r: rand(0, 6.28), pine, fall: 0, fallT: 0, ax: 0, az: 0, burnt: false });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.2, 5); trunkGeo.translate(0, 1.1, 0);
  const pineGeo = new THREE.ConeGeometry(1.5, 4.5, 6); pineGeo.translate(0, 3.9, 0);
  const leafGeo = new THREE.IcosahedronGeometry(1.7, 0); leafGeo.translate(0, 3.4, 0);
  const pines = list.filter(t => t.pine), leafs = list.filter(t => !t.pine);
  const trunks = new THREE.InstancedMesh(trunkGeo, patchMaterial(new THREE.MeshLambertMaterial({ color: 0x3e3128 })), list.length);
  const pm = new THREE.InstancedMesh(pineGeo, patchMaterial(new THREE.MeshLambertMaterial({ color: 0xffffff })), Math.max(1, pines.length));
  const lm = new THREE.InstancedMesh(leafGeo, patchMaterial(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true })), Math.max(1, leafs.length));
  for (const m of [trunks, pm, lm]) { m.castShadow = true; m.receiveShadow = false; G.scene.add(m); }
  pm.count = pines.length; lm.count = leafs.length;
  const c = new THREE.Color();
  const snowy = groundType === 'winter';
  list.forEach((t, i) => { t.ti = i; });
  pines.forEach((t, i) => { t.mi = i; t.mesh = pm; c.setHex(snowy ? 0x7f8d84 : pal.canopy[2]); c.offsetHSL(0, 0, rand(-0.04, 0.04)); pm.setColorAt(i, c); });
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
  // grille spatiale pour ne tester que les arbres proches
  const GC = 16, gn = Math.ceil(T.size / GC), cells = new Map();
  const ck = (x, z) => Math.floor((x + T.half) / GC) + Math.floor((z + T.half) / GC) * gn;
  for (const t of list) { const k = ck(t.x, t.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
  const near = (x, z, r) => {
    const out = [];
    const i0 = Math.floor((x - r + T.half) / GC), i1 = Math.floor((x + r + T.half) / GC);
    const j0 = Math.floor((z - r + T.half) / GC), j1 = Math.floor((z + r + T.half) / GC);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = cells.get(i + j * gn); if (c) out.push(...c); }
    return out;
  };
  return {
    list,
    blast(x, z, r) {
      for (const t of near(x, z, r)) {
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
    clear(x, z, w, d) {    // un chantier fait disparaître les arbres de l'emprise
      let n = 0;
      for (const t of near(x, z, Math.max(w, d))) if (!t.gone && Math.abs(t.x - x) < w / 2 && Math.abs(t.z - z) < d / 2) { t.gone = true; t.s = 0; t.fallT = -1; falling.delete(t); setM(t); n++; }
      if (n) for (const m of [trunks, pm, lm]) m.instanceMatrix.needsUpdate = true;
      return n;
    },
    reseat(x, z, r) {      // recale les arbres proches après une modification du relief
      let n = 0;
      for (const t of near(x, z, r)) if (!t.gone && t.fallT === 0) { setM(t); n++; }
      if (n) for (const m of [trunks, pm, lm]) m.instanceMatrix.needsUpdate = true;
    },
    crush(x, z, r) {      // un char écrase les arbres
      for (const t of near(x, z, r)) if (t.fallT === 0 && Math.abs(t.x - x) < r && Math.abs(t.z - z) < r && Math.hypot(t.x - x, t.z - z) < r) {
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

// texture de détail répétable : R = fin (brins, gravier), G = moyen (mottes, touffes), B = large (taches)
function groundDetailTexture(THREE) {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), img = c.createImageData(S, S), d = img.data;
  const rnd = (() => { let a = 1234567; return () => ((a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); })();
  // bruit de valeur périodique
  const vnoise = (period, seed) => {
    const g = []; for (let k = 0; k < period * period; k++) g.push(rnd());
    return (x, y) => {
      const fx = x / S * period, fy = y / S * period, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
      const at = (a, b) => g[((b % period) + period) % period * period + ((a % period) + period) % period];
      const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
      return (at(i, j) * (1 - su) + at(i + 1, j) * su) * (1 - sv) + (at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su) * sv;
    };
  };
  const n32 = vnoise(32, 1), n64 = vnoise(64, 2), n8 = vnoise(8, 3), n16 = vnoise(16, 4), n4 = vnoise(4, 5), n6 = vnoise(6, 6);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = (y * S + x) * 4;
    const fine = 0.55 * n64(x, y) + 0.45 * rnd();
    d[k] = 255 * Math.min(1, Math.max(0, fine));
    d[k + 1] = 255 * (0.65 * n16(x, y) + 0.35 * n32(x, y));
    d[k + 2] = 255 * (0.6 * n4(x, y) + 0.4 * n8(x, y)) * 0.7 + 255 * 0.3 * n6(x, y);
    d[k + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  // brins et cailloux sombres/clairs, dessinés avec répétition sur les bords
  for (let n = 0; n < 1400; n++) {
    const x = rnd() * S, y = rnd() * S, a = rnd() * Math.PI, l = 1 + rnd() * 3, v = rnd() < 0.6 ? 40 : 215;
    c.strokeStyle = `rgba(${v},${v},${v},0.35)`; c.lineWidth = 0.7;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      c.beginPath(); c.moveTo(x + ox, y + oy); c.lineTo(x + ox + Math.cos(a) * l, y + oy - Math.sin(a) * l); c.stroke();
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
