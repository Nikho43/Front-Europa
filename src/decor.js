// Décor : poteaux électriques le long des routes, hérissons antichars, caisses, fûts, épaves de voitures.
// Tout est instancié (peu d'appels de dessin) ; les explosions couchent ou effacent les objets proches.
import { G, rand } from './state.js';
import { patchMaterial } from './fow.js';

const kinds = {};
function makeKind(name, geo, color, cap) {
  const THREE = G.THREE;
  const m = new THREE.InstancedMesh(geo, patchMaterial(new THREE.MeshLambertMaterial({ color })), cap);
  m.castShadow = true; m.receiveShadow = true; m.count = 0;
  G.scene.add(m);
  kinds[name] = { m, items: [] };
}
function merge(parts) {
  const THREE = G.THREE;
  // fusion simple de géométries (positions + normales), sans dépendance externe
  const geos = parts.map(([g, x, y, z, rx = 0, ry = 0, rz = 0]) => { const c = g.toNonIndexed(); c.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); return c; });
  const n = geos.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) { pos.set(g.attributes.position.array, o * 3); nrm.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return out;
}

const m4 = () => new G.THREE.Matrix4();
function place(kind, x, z, ry, s = 1, tilt = 0) {
  const K = kinds[kind], T = G.terrain, THREE = G.THREE;
  if (K.m.count >= K.m.instanceMatrix.count) return;
  const y = T.height(x, z);
  if (y < T.waterLevel + 0.2) return;
  const it = { x, z, ry, s, i: K.m.count++, alive: true };
  K.m.setMatrixAt(it.i, m4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, ry, 0)), new THREE.Vector3(s, s, s)));
  K.items.push(it);
}

export function scatterDecor(T) {
  const THREE = G.THREE, B = (w, h, d) => new THREE.BoxGeometry(w, h, d), C = (r, h) => new THREE.CylinderGeometry(r, r, h, 8);
  makeKind('pole', merge([[C(0.12, 8), 0, 4, 0], [B(2.2, 0.12, 0.12), 0, 7.4, 0], [B(0.15, 0.25, 0.15), -0.9, 7.6, 0], [B(0.15, 0.25, 0.15), 0.9, 7.6, 0]]), 0x3a332c, 900);
  makeKind('hedgehog', merge([[B(0.25, 0.25, 2.2), 0, 0.6, 0, 0.6, 0, 0], [B(0.25, 0.25, 2.2), 0, 0.6, 0, -0.6, 1.05, 0], [B(0.25, 0.25, 2.2), 0, 0.6, 0, 0.6, 2.1, 0]]), 0x3b3632, 900);
  makeKind('crate', merge([[B(1.2, 0.9, 1.2), 0, 0.45, 0], [B(1.2, 0.9, 1.2), 1.3, 0.45, 0.2], [B(1.1, 0.8, 1.1), 0.6, 1.3, 0.1]]), 0x5c5440, 400);
  makeKind('barrel', merge([[C(0.4, 1.1), 0, 0.55, 0], [C(0.4, 1.1), 0.85, 0.55, 0.1], [C(0.4, 1.1), 0.4, 0.55, 0.8]]), 0x6b2f26, 400);
  makeKind('car', merge([[B(1.8, 0.7, 4.2), 0, 0.55, 0], [B(1.6, 0.6, 2.0), 0, 1.15, -0.3]]), 0x2a2522, 200);

  // poteaux électriques le long des routes, un tous les 22 m, légèrement décalés
  for (const [ax, az, bx, bz] of T.roads) {
    const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, ry = Math.atan2(dx, dz);
    for (let t = 11; t < L - 11; t += 22) {
      const x = ax + dx * t + dz * 5, z = az + dz * t - dx * 5;
      if (T.areaFree(x, z, 1, 1) && !G.oil.some(o => Math.hypot(o.x - x, o.z - z) < 5)) place('pole', x, z, ry + Math.PI / 2, 1, rand(-0.04, 0.04));
    }
  }
  // hérissons en lignes devant les bases et aux entrées de villages
  for (const b of T.bases) {
    const a0 = Math.atan2(T.village.z - b.z, T.village.x - b.x);
    for (let k = -6; k <= 6; k++) {
      const a = a0 + k * 0.07, x = b.x + Math.cos(a) * 46, z = b.z + Math.sin(a) * 46;
      if (T.areaFree(x, z, 2, 2) && T.roadDist(x, z) > 4) place('hedgehog', x, z, rand(0, 6));
    }
  }
  for (const v of T.villages) {
    for (let k = 0; k < 14; k++) {
      const a = rand(0, Math.PI * 2), r = rand(24, 40) * Math.sqrt(v.size), x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r;
      if (!T.areaFree(x, z, 3, 3)) continue;
      const kind = ['hedgehog', 'hedgehog', 'crate', 'barrel', 'car'][k % 5];
      place(kind, x, z, rand(0, 6), 1, kind === 'car' ? rand(-0.1, 0.1) : 0);
    }
  }
  // épaves sur les routes
  for (let k = 0; k < T.size / 40; k++) {
    const [ax, az, bx, bz] = T.roads[Math.floor(rand(0, T.roads.length))], t = rand(0.15, 0.85);
    const x = ax + (bx - ax) * t + rand(-3, 3), z = az + (bz - az) * t + rand(-3, 3);
    if (T.areaFree(x, z, 3, 3)) place('car', x, z, Math.atan2(bx - ax, bz - az) + rand(-0.6, 0.6));
  }
  for (const K of Object.values(kinds)) K.m.instanceMatrix.needsUpdate = true;
}

// Souffle d'une explosion : les objets proches disparaissent (projetés en débris).
export function blastDecor(x, z, r) {
  const THREE = G.THREE, zero = m4().makeScale(0, 0, 0);
  for (const K of Object.values(kinds)) {
    let changed = false;
    for (const it of K.items) if (it.alive && Math.abs(it.x - x) < r && Math.abs(it.z - z) < r && Math.hypot(it.x - x, it.z - z) < r) {
      it.alive = false; K.m.setMatrixAt(it.i, zero); changed = true;
    }
    if (changed) K.m.instanceMatrix.needsUpdate = true;
  }
}
