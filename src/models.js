// Modèles procéduraux (aucun asset externe) : soldats, blindés, bâtiments en morceaux.
import { G, rand } from './state.js';
import { patchMaterial } from './fow.js';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, patchMaterial(new G.THREE.MeshLambertMaterial({ color, ...opts })));
  return matCache.get(key);
}
function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new G.THREE.Mesh(new G.THREE.BoxGeometry(w, h, d), typeof color === 'number' ? mat(color) : color);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
const rx = (m, a) => { m.rotation.x = a; return m; };
function cyl(rt, rb, h, color, seg = 8) {
  const m = new G.THREE.Mesh(new G.THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
  m.castShadow = true; return m;
}

// ---------- Infanterie ----------
export function makeSoldier(faction, kind, gear) {
  const THREE = G.THREE, F = faction;
  const g = new THREE.Group();
  const uni = gear === 'sf' ? 0x2c2f2b : gear === 'spy' ? 0x4a4a4c : F.camo, skin = 0xc9a27e, dark = 0x2b2b2b;
  const parts = {};
  const torso = box(0.55, 0.7, 0.32, uni, 0, 1.15, 0); parts.torso = torso;
  if (gear !== 'spy') {
    const vest = box(0.6, 0.45, 0.36, mat(new THREE.Color(uni).multiplyScalar(0.75).getHex()), 0, 0.05, 0); torso.add(vest);
  } else torso.add(box(0.6, 0.5, 0.36, 0x3a3836, 0, -0.35, 0));    // pans du manteau
  const band = box(0.62, 0.08, 0.38, gear === 'medic' ? 0xd8d8d0 : F.color, 0, 0.12, 0); torso.add(band);
  if (gear === 'medic') { torso.add(box(0.24, 0.07, 0.04, 0xb02020, 0, 0.1, -0.2)); torso.add(box(0.07, 0.24, 0.04, 0xb02020, 0, 0.1, -0.2)); }
  if (gear === 'engineer' || gear === 'fpv' || gear === 'medic') {
    const pack = box(0.45, 0.5, 0.25, gear === 'medic' ? 0xbab6aa : 0x3a3a30, 0, 0.05, -0.28); torso.add(pack);
    if (gear === 'fpv') pack.add(box(0.03, 0.8, 0.03, 0x222222, 0.15, 0.6, 0));
    if (gear === 'engineer') pack.add(box(0.08, 0.7, 0.08, 0x777066, -0.15, 0.4, -0.05));
  }
  const head = new THREE.Group(); head.position.set(0, 1.68, 0);
  const face = box(0.3, 0.3, 0.3, gear === 'sf' ? 0x1e1e1e : skin); head.add(face);
  const hatCol = new THREE.Color(uni).multiplyScalar(0.85).getHex();
  if (gear === 'spy') { head.add(box(0.5, 0.04, 0.5, 0x262626, 0, 0.17, 0)); head.add(box(0.32, 0.14, 0.32, 0x262626, 0, 0.24, 0)); }
  else if (gear === 'sniper') { head.add(box(0.52, 0.05, 0.52, hatCol, 0, 0.16, 0)); head.add(box(0.32, 0.1, 0.32, hatCol, 0, 0.22, 0)); }
  else {
    head.add(box(0.38, 0.16, 0.38, mat(hatCol), 0, 0.15, 0));
    if (gear === 'medic') head.add(box(0.16, 0.12, 0.05, 0xd8d8d0, 0, 0.16, 0.19));
  }
  if (gear === 'fpv') head.add(box(0.32, 0.1, 0.1, 0x111111, 0, 0.03, 0.16));
  parts.head = head;
  const mkLimb = (x, y, len, w, color) => {
    const p = new THREE.Group(); p.position.set(x, y, 0);
    p.add(box(w, len, w, color, 0, -len / 2, 0));
    return p;
  };
  parts.legL = mkLimb(-0.15, 0.8, 0.8, 0.22, uni);
  parts.legR = mkLimb(0.15, 0.8, 0.8, 0.22, uni);
  parts.armL = mkLimb(-0.36, 1.45, 0.65, 0.17, uni);
  parts.armR = mkLimb(0.36, 1.45, 0.65, 0.17, uni);
  parts.armL.rotation.x = -1.1; parts.armR.rotation.x = -0.9;
  const gun = new THREE.Group();
  if (gear === 'tube' || gear === 'manpads') {
    const r = gear === 'manpads' ? 0.13 : 0.11;
    const tube = cyl(r, r, gear === 'manpads' ? 1.6 : 1.4, gear === 'manpads' ? 0x4a4e3e : 0x3b4232); tube.rotation.x = Math.PI / 2; gun.add(tube);
    if (gear === 'manpads') gun.add(box(0.1, 0.25, 0.15, dark, 0, -0.2, 0.2));
    gun.position.set(0.28, 1.62, 0.1);
  } else if (gear === 'mg') {
    gun.add(box(0.1, 0.13, 1.25, dark, 0, 0, 0.35)); gun.add(box(0.16, 0.18, 0.2, 0x3a3a2a, 0, -0.12, 0.2));
    gun.position.set(0.12, 1.22, 0.35);
  } else if (gear === 'sniper') {
    gun.add(box(0.06, 0.08, 1.45, dark, 0, 0, 0.4)); gun.add(box(0.07, 0.08, 0.35, 0x111111, 0, 0.09, 0.3));
    gun.position.set(0.12, 1.25, 0.35);
  } else if (gear === 'fpv') {
    gun.add(box(0.3, 0.06, 0.2, 0x222222)); gun.position.set(0, 1.15, 0.35);
  } else if (gear === 'spy' || gear === 'medic') {
    gun.add(box(0.05, 0.08, 0.25, dark)); gun.position.set(0.3, 1.0, 0.15);
  } else {
    gun.add(box(0.07, 0.1, 0.9, dark, 0, 0, 0.25));
    gun.position.set(0.12, 1.25, 0.35);
  }
  parts.gun = gun;
  for (const k in parts) g.add(parts[k]);
  g.scale.setScalar(1.2);
  g.userData.parts = parts;
  return g;
}

// ---------- Blindés et camions ----------
const VDIM = { tank: [5.2, 3], heavy: [6, 3.3], td: [5.6, 3], arty: [5.6, 3], ifv: [5, 2.9], spaa: [5.2, 3], crane: [5.6, 2.9],
  mg: [4.2, 2.3], apc: [5.8, 2.8], gun: [7.2, 2.6], mlrs: [6.8, 2.7], ballistic: [8.4, 2.9], sam: [7.2, 2.8], ew: [6.6, 2.7], cargo: [6.6, 2.6] };
export function makeVehicle(F, kind, st = { model: 'tracked', top: kind === 'arty' ? 'arty' : 'tank' }) {
  const THREE = G.THREE;
  const g = new THREE.Group();
  const top = st.top || 'tank', tracked = st.model === 'tracked';
  const body = new THREE.Color(F.camo).getHex();
  const dark = new THREE.Color(F.camo).multiplyScalar(0.6).getHex();
  const hull = new THREE.Group(); g.add(hull);
  const [L, W] = VDIM[top] || [5.2, 3];
  const truck = !tracked && !['mg', 'apc'].includes(top);
  let deckY = 1.3;
  if (tracked) {
    const hh = top === 'heavy' ? 0.85 : 0.75;
    hull.add(box(W * 0.92, hh, L, body, 0, 0.6 + hh / 2, 0));
    hull.add(rx(box(W * 0.8, 0.3, L * 0.35, body, 0, 1.0, L * 0.5), -0.5));
    for (const s of [-1, 1]) {
      hull.add(box(0.7, 0.85, L * 1.02, 0x262626, s * W * 0.5, 0.48, 0));
      const nw = Math.round(L / 1.05);
      for (let k = 0; k < nw; k++) { const w = cyl(0.36, 0.36, 0.72, 0x3a3a3a, 10); w.rotation.z = Math.PI / 2; w.position.set(s * W * 0.5, 0.42, -L * 0.42 + k * (L * 0.84) / (nw - 1)); hull.add(w); }
    }
    hull.add(box(W * 0.94, 0.08, 0.5, F.color, 0, 0.62 + hh, -L * 0.42));
    deckY = 0.6 + hh;
  } else if (!truck) {   // blindé à roues
    hull.add(box(W, 1.1, L, body, 0, 1.25, 0));
    hull.add(rx(box(W * 0.9, 0.5, 1.2, body, 0, 1.5, L * 0.5), -0.6));
    const ax = top === 'apc' ? 4 : 2;
    for (let a = 0; a < ax; a++) for (const s of [-1, 1]) { const w = cyl(0.55, 0.55, 0.5, 0x222222, 12); w.rotation.z = Math.PI / 2; w.position.set(s * W * 0.52, 0.55, -L * 0.35 + a * (L * 0.7) / (ax - 1)); hull.add(w); }
    hull.add(box(W + 0.04, 0.1, 0.6, F.color, 0, 1.75, -L * 0.3));
    deckY = 1.8;
  } else {               // camion : cabine à l'avant, plateau derrière
    hull.add(box(W * 0.85, 0.5, L, 0x2a2a28, 0, 0.95, 0));
    const cab = box(W, 1.6, 1.9, body, 0, 1.95, L / 2 - 1); hull.add(cab);
    hull.add(box(W * 0.9, 0.6, 0.06, 0x2c3438, 0, 2.3, L / 2 - 0.02));
    hull.add(box(W + 0.04, 0.12, 0.5, F.color, 0, 2.6, L / 2 - 1.2));
    const ax = L > 7.5 ? 4 : 3;
    for (let a = 0; a < ax; a++) for (const s of [-1, 1]) { const w = cyl(0.55, 0.55, 0.45, 0x1e1e1e, 12); w.rotation.z = Math.PI / 2; w.position.set(s * W * 0.45, 0.55, L / 2 - 1.2 - a * (L - 2) / (ax - 1)); hull.add(w); }
    hull.add(box(W, 0.2, L - 2.1, body, 0, 1.3, -1.05));
    deckY = 1.4;
  }
  const turret = new THREE.Group();
  let muzzle = [4.5, 1.7];
  const barrel = (len, r, y, z) => { const b = cyl(r * 0.85, r, len, dark); b.rotation.x = Math.PI / 2; b.position.set(0, y, z + len / 2); return b; };
  switch (top) {
    case 'tank': case 'heavy': {
      const big = top === 'heavy';
      turret.position.set(0, deckY + 0.35, -0.1);
      turret.add(box(big ? 2.5 : 2.2, big ? 0.75 : 0.62, big ? 2.9 : 2.5, body, 0, 0, 0));
      turret.add(box(1.6, 0.25, 1.4, F.color, 0, big ? 0.45 : 0.38, -0.3));
      if (big) { turret.add(box(2.6, 0.5, 0.6, dark, 0, 0, -1.6)); turret.add(box(0.4, 0.4, 0.4, 0x222222, 0.7, 0.55, 0.3)); }
      turret.add(barrel(big ? 4.6 : 3.8, 0.14, 0.05, 1.1));
      turret.add(box(0.6, 0.45, 0.5, dark, 0, 0, 1.3));
      muzzle = [big ? 6.2 : 5, deckY + 0.4];
      break;
    }
    case 'td': {
      turret.position.set(0, deckY + 0.3, -0.6);
      turret.add(box(2.2, 0.6, 2.2, body));
      const rack = new THREE.Group(); rack.position.set(0, 0.8, 0.2);
      for (const sx of [-0.45, 0.45]) for (const sy of [0, 0.42]) { const t = cyl(0.17, 0.17, 2, 0x3c4234, 8); t.rotation.x = Math.PI / 2; t.position.set(sx, sy, 0); rack.add(t); }
      turret.add(rack); muzzle = [2.5, deckY + 1.4];
      break;
    }
    case 'arty': {
      turret.position.set(0, deckY + 0.3, -0.9);
      turret.add(box(2.6, 1.25, 3.2, body, 0, 0.3, 0));
      turret.add(box(2.0, 0.14, 2.2, F.color, 0, 0.98, -0.3));
      const pivot = new THREE.Group(); pivot.position.set(0, 0.4, 1.6); pivot.rotation.x = -0.35;
      pivot.add(barrel(5.5, 0.17, 0, 0)); turret.add(pivot); turret.userData.pivot = pivot;
      muzzle = [6.5, deckY + 2.2];
      break;
    }
    case 'ifv': case 'mg': case 'apc': {
      turret.position.set(0, deckY + 0.25, top === 'apc' ? 0.6 : -0.1);
      if (top === 'ifv') { turret.add(box(1.7, 0.55, 1.8, body)); turret.add(barrel(2.4, 0.07, 0.05, 0.8)); turret.add(box(0.35, 0.35, 0.9, 0x3c4234, 0.95, 0.15, 0)); muzzle = [3.4, deckY + 0.35]; }
      else { turret.add(box(0.7, 0.4, 0.7, dark)); turret.add(barrel(1.3, 0.05, 0.05, 0.3)); muzzle = [2.2, deckY + 0.35]; }
      if (top === 'apc') hull.add(box(W * 0.9, 0.5, L * 0.5, body, 0, 2.0, -L * 0.15));
      break;
    }
    case 'spaa': {
      turret.position.set(0, deckY + 0.35, -0.3);
      turret.add(box(2.1, 0.9, 2.1, body));
      for (const sx of [-1.25, 1.25]) { const b = barrel(2.6, 0.07, 0.3, 0.2); b.position.x = sx; turret.add(b); }
      const radar = box(1.4, 0.7, 0.1, 0x3a3c3a, 0, 1.0, -0.8); turret.add(radar); turret.userData.radar = radar;
      muzzle = [3, deckY + 0.7];
      break;
    }
    case 'crane': {
      turret.position.set(0, deckY + 0.2, -1.2);
      turret.add(box(1.4, 0.6, 1.4, dark));
      const boom = box(0.3, 0.3, 4.2, 0xb59a3a, 0, 1.0, 1.3); boom.rotation.x = -0.45; turret.add(boom);
      if (!tracked) hull.add(box(W * 0.9, 0.8, 1.5, 0x4a4a42, 0, 1.8, -L / 2 + 1));
      else hull.add(box(W * 0.9, 0.3, 1.2, 0x55554d, 0, 0.6, L / 2 + 0.3));
      break;
    }
    case 'gun': {    // CAESAR : canon monté à l'arrière du camion
      turret.position.set(0, deckY + 0.3, -L / 2 + 1.4);
      turret.add(box(1.2, 0.5, 1.2, dark));
      const pivot = new THREE.Group(); pivot.position.set(0, 0.3, 0); pivot.rotation.x = -0.3;
      pivot.add(barrel(6, 0.15, 0, -0.5)); turret.add(pivot);
      turret.rotation.y = Math.PI;
      muzzle = [6, deckY + 2];
      break;
    }
    case 'mlrs': case 'sam': case 'ballistic': {
      turret.position.set(0, deckY + 0.2, -L / 2 + 2.6);
      const pivot = new THREE.Group(); pivot.rotation.x = top === 'ballistic' ? -1.0 : -0.5;
      if (top === 'mlrs') { const pod = box(2.2, 1.0, 3.6, 0x4b4f42, 0, 0.6, 0.4); pod.add(box(2.0, 0.85, 0.05, 0x222222, 0, 0, 1.8)); pivot.add(pod); }
      else if (top === 'sam') { for (const sx of [-0.6, 0.6]) for (const sy of [0.4, 1.2]) { const t = cyl(0.36, 0.36, 4.4, 0x5a5d52, 10); t.rotation.x = Math.PI / 2; t.position.set(sx, sy, 0.6); pivot.add(t); } }
      else { const m = cyl(0.42, 0.42, 6.6, 0x5c5e57, 12); m.rotation.x = Math.PI / 2; m.position.set(0, 0.7, 1.4); pivot.add(m); const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.3, 12), mat(0x5c5e57)); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.7, 5.3); pivot.add(nose); }
      turret.add(pivot); turret.userData.pivot = pivot;
      muzzle = [3, deckY + 2.2];
      break;
    }
    case 'ew': {
      turret.position.set(0, deckY + 0.2, -1);
      turret.add(box(2.2, 1.6, 3.2, 0x4e5045, 0, 0.8, 0));
      const dish = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 6, 0, Math.PI * 2, 0, 1.0), mat(0x9a9c96, { side: THREE.DoubleSide }));
      dish.position.set(0, 3.2, 0); dish.rotation.x = -1.9; dish.castShadow = true; turret.add(dish);
      turret.add(box(0.1, 1.6, 0.1, 0x333333, 0, 2.3, 0));
      break;
    }
    case 'cargo': {
      hull.add(box(W * 0.95, 1.6, L - 2.4, 0x4c4c3e, 0, 2.2, -1.1));
      hull.add(box(W * 0.97, 0.1, L - 2.3, 0x3c3c32, 0, 3.05, -1.1));
      break;
    }
  }
  g.add(turret);
  g.userData.turret = turret; g.userData.hull = hull; g.userData.muzzle = muzzle;
  return g;
}

// ---------- Hélicoptères ----------
export function makeHeli(F, factionId, st) {
  if (st?.heavy) return makeTransHeli(F, factionId);
  const THREE = G.THREE, g = new THREE.Group();
  const body = new THREE.Color(F.camo).multiplyScalar(0.85).getHex(), dark = 0x262826;
  const coax = factionId === 'russia';            // Ka-52 : rotors coaxiaux, pas de rotor de queue
  g.add(box(1.5, 1.5, 5, body, 0, 0, 0.3));         // fuselage
  g.add(box(1.1, 1.0, 1.6, 0x2c3438, 0, 0.55, 1.7)); // cockpit en tandem
  g.add(rx(box(1.3, 0.9, 1.4, body, 0, 0.3, 3.3), 0.35));   // nez
  const boom = box(0.5, 0.5, 5.2, body, 0, 0.3, -4.4); g.add(boom);
  g.add(box(0.15, 1.6, 1.1, body, 0, 1.0, -6.8));   // dérive
  g.add(box(2.2, 0.12, 0.7, body, 0, 0.35, -6.4));  // stabilisateur
  g.add(box(3.6, 0.18, 0.9, body, 0, -0.1, 0.4));   // ailettes
  for (const sd of [-1, 1]) {
    const pod = cyl(0.28, 0.28, 1.4, dark, 8); pod.rotation.x = Math.PI / 2; pod.position.set(sd * 1.6, -0.35, 0.5); g.add(pod);
    g.add(box(0.12, 0.12, 3.4, 0x333333, sd * 0.75, -1.15, 0.3));    // patins
  }
  g.add(box(1.54, 0.25, 1.2, F.color, 0, 0.2, -1.2)); // bande de faction
  g.add(box(0.55, 0.35, 0.55, dark, 0, -0.85, 2.6));  // tourelle canon
  const rotors = [];
  const mkRotor = (y, blades) => {
    const r = new THREE.Group(); r.position.set(0, y, 0.2);
    for (let k = 0; k < blades; k++) { const b = box(0.35, 0.06, 13, 0x1d1f1e); b.rotation.y = (k / blades) * Math.PI; b.castShadow = true; r.add(b); }
    r.add(cyl(0.25, 0.3, 0.5, dark, 8));
    g.add(r); rotors.push(r);
  };
  g.add(box(0.6, 0.6, 0.8, dark, 0, 1.0, 0.2));
  mkRotor(1.4, 2);
  if (coax) mkRotor(2.1, 2);
  let tail = null;
  if (!coax) {
    tail = new THREE.Group(); tail.position.set(0.25, 1.1, -6.8);
    const b = box(0.06, 2.4, 0.25, 0x1d1f1e); tail.add(b); tail.rotation.order = 'XYZ'; g.add(tail);
  }
  g.userData.rotors = rotors; g.userData.tail = tail;
  g.scale.setScalar(0.85);
  return g;
}

// Hélicoptère de transport : rotors en tandem (OTAN, Chine) ou Mi-8 (Russie)
function makeTransHeli(F, factionId) {
  const THREE = G.THREE, g = new THREE.Group();
  const body = new THREE.Color(F.camo).multiplyScalar(0.9).getHex(), dark = 0x262826;
  const tandem = factionId !== 'russia';
  g.add(box(2.4, 2.4, 9, body, 0, 0, 0));
  g.add(rx(box(2.2, 1.4, 1.6, 0x2c3438, 0, 0.3, 5), 0.3));
  g.add(box(2.44, 0.3, 2, F.color, 0, 0.6, -1));
  for (const sd of [-1, 1]) g.add(box(0.6, 0.8, 3, dark, sd * 1.4, -0.9, 0));
  const rotors = [];
  const mkRotor = (y, z, blades, len) => {
    const r = new THREE.Group(); r.position.set(0, y, z);
    for (let k = 0; k < blades; k++) { const b = box(0.4, 0.06, len, 0x1d1f1e); b.rotation.y = (k / blades) * Math.PI; r.add(b); }
    g.add(r); rotors.push(r);
  };
  let tail = null;
  if (tandem) {
    g.add(box(1.4, 2.2, 2, body, 0, 1.6, -3.6));
    mkRotor(2.8, 3.6, 3, 13); mkRotor(2.9, -3.8, 3, 13);
  } else {
    g.add(box(0.7, 0.7, 6, body, 0, 0.6, -7)); g.add(box(0.2, 1.8, 1.2, body, 0, 1.3, -9.6));
    g.add(box(1.2, 0.8, 2.4, dark, 0, 1.6, 0.6));
    mkRotor(2.2, 0.4, 5, 16);
    tail = new THREE.Group(); tail.position.set(0.3, 1.4, -9.6); tail.add(box(0.06, 2.4, 0.25, 0x1d1f1e)); g.add(tail);
  }
  g.userData.rotors = rotors; g.userData.tail = tail;
  g.scale.setScalar(0.85);
  return g;
}

// ---------- Avions ----------
export function makeJet(F, st) {
  const THREE = G.THREE, g = new THREE.Group();
  const grey = st.top === 'cas' ? new THREE.Color(F.camo).multiplyScalar(0.9).getHex() : 0x6a6f72, dark = 0x2c2f31;
  const kind = st.top || 'fighter';
  if (kind === 'cas') {   // ailes droites, réacteurs sur le dos
    g.add(box(1.3, 1.3, 10, grey, 0, 0, 0));
    g.add(box(15, 0.25, 2.2, grey, 0, -0.2, 0.6));
    for (const sd of [-1, 1]) { const e = cyl(0.6, 0.6, 2.6, dark, 10); e.rotation.x = Math.PI / 2; e.position.set(sd * 1.3, 0.8, -2.6); g.add(e); g.add(box(0.15, 1.8, 1.3, grey, sd * 2.2, 0.9, -4.6)); }
    g.add(box(5, 0.2, 1.4, grey, 0, 0.2, -4.4));
    g.add(box(0.8, 0.6, 1.2, 0x2c3438, 0, 0.8, 3));
  } else {
    const L = kind === 'strike' ? 13 : 12;
    g.add(box(1.5, 1.2, L, grey, 0, 0, 0));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.8, 8), mat(grey)); nose.rotation.x = Math.PI / 2; nose.position.z = L / 2 + 1.4; nose.castShadow = true; g.add(nose);
    const wing = new THREE.Shape(); wing.moveTo(0, 3); wing.lineTo(6, -2.5); wing.lineTo(6, -3.6); wing.lineTo(0, -3.6); wing.lineTo(-6, -3.6); wing.lineTo(-6, -2.5); wing.lineTo(0, 3);
    const wm = new THREE.Mesh(new THREE.ExtrudeGeometry(wing, { depth: 0.2, bevelEnabled: false }), mat(grey)); wm.rotation.x = Math.PI / 2; wm.position.y = 0.1; wm.castShadow = true; g.add(wm);
    for (const sd of [-1, 1]) { const f = box(0.15, 2, 1.8, grey, sd * 1.2, 1.2, -L / 2 + 1.2); f.rotation.z = sd * 0.35; g.add(f); }
    g.add(box(0.9, 0.6, kind === 'strike' ? 2.6 : 1.8, 0x2c3438, 0, 0.75, L / 2 - 2.2));
    if (kind === 'strike') for (const sd of [-1, 1]) g.add(box(0.5, 0.5, 2.2, dark, sd * 2.4, -0.5, 0));
  }
  g.add(box(1.6, 0.1, 1, F.color, 0, 0.62, -1));
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2, 8), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.7 }));
  flame.rotation.x = -Math.PI / 2; flame.position.z = kind === 'cas' ? -4.2 : -7; if (kind === 'cas') flame.visible = false; g.add(flame);
  g.userData.flame = flame;
  g.scale.setScalar(0.62);
  return g;
}

// ---------- Drones ----------
export function makeDrone(F, st) {
  const THREE = G.THREE, g = new THREE.Group();
  const grey = 0x8a8e8e, dark = 0x2c2f31;
  const props = [];
  if (st.model === 'loiter') {
    g.add(box(0.35, 0.35, 2.2, 0x5a5e58, 0, 0, 0));
    for (const z of [0.6, -0.7]) { const w = box(2.4, 0.06, 0.35, 0x5a5e58, 0, 0, z); w.rotation.z = 0.6; g.add(w); const w2 = box(2.4, 0.06, 0.35, 0x5a5e58, 0, 0, z); w2.rotation.z = -0.6; g.add(w2); }
    g.add(box(0.36, 0.1, 0.4, F.color, 0, 0.2, -0.3));
    const p = new THREE.Group(); p.position.z = -1.15; p.add(box(1, 0.05, 0.1, dark)); g.add(p); props.push(p);
    g.scale.setScalar(1.1);
  } else {
    g.add(box(0.8, 0.8, 6, grey, 0, 0, 0));
    g.add(box(14, 0.15, 1.1, grey, 0, 0.3, 0.3));
    for (const sd of [-1, 1]) { const t = box(0.1, 1.2, 0.8, grey, sd * 0.7, 0.4, -2.8); t.rotation.z = sd * 0.8; g.add(t); }
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), mat(grey))).children.at(-1).position.set(0, 0.15, 2.9);
    g.add(box(0.4, 0.4, 0.4, dark, 0, -0.55, 1.8));
    g.add(box(0.82, 0.1, 1, F.color, 0, 0.42, -1));
    const p = new THREE.Group(); p.position.z = -3.1; p.add(box(2, 0.08, 0.2, dark)); g.add(p); props.push(p);
    g.scale.setScalar(0.8);
  }
  g.userData.props = props;
  return g;
}

// ---------- Navires ----------
export function makeShip(F, st) {
  const THREE = G.THREE, g = new THREE.Group();
  const top = st.top, L = st.len || 12;
  const hullC = top === 'sub' ? 0x1e2022 : top === 'usv' ? 0x4a4e50 : 0x5b6066, deckC = 0x4a4d50, dark = 0x2c2f31;
  const W = top === 'sub' ? 1.8 : top === 'barge' ? L * 0.42 : L * 0.16 + 1.2;
  const turret = new THREE.Group();
  let muzzle = [3, 2];
  if (top === 'sub') {
    const b = cyl(W / 2, W / 2, L, hullC, 12); b.rotation.x = Math.PI / 2; b.position.y = -0.2; g.add(b);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(W / 2, 10, 8), mat(hullC)); nose.position.set(0, -0.2, L / 2); g.add(nose);
    g.add(box(0.8, 1.6, 2.6, hullC, 0, 1.2, L * 0.15));
    g.add(box(2.4, 0.1, 0.6, hullC, 0, 1.6, L * 0.15));
    g.add(box(0.1, 1.2, 1, hullC, 0, 0.5, -L / 2 + 0.4));
    g.add(box(0.82, 0.15, 0.6, F.color, 0, 2.05, L * 0.15));
    g.userData.sub = true;
  } else {
    g.add(box(W, 1.4, L * 0.78, hullC, 0, 0.2, -L * 0.11));
    const bow = box(W * 0.72, 1.4, W * 0.72, hullC, 0, 0.2, L * 0.28); bow.rotation.y = Math.PI / 4; bow.scale.z = (L * 0.32) / (W * 0.72); g.add(bow);
    g.add(box(W * 0.98, 0.08, L * 0.76, deckC, 0, 0.95, -L * 0.11));
    g.add(box(W * 1.01, 0.18, L * 0.3, F.color, 0, 0.5, -L * 0.3));
    if (top === 'barge') {
      for (const sd of [-1, 1]) g.add(box(0.3, 1.2, L * 0.75, hullC, sd * W / 2, 1.5, -L * 0.11));
      g.add(box(W, 1.2, 0.3, 0x4a4e50, 0, 1.5, L * 0.28));
      g.add(box(2, 2, 2, hullC, W / 2 - 1.2, 2, -L * 0.42));
    } else if (top === 'usv') {
      g.add(box(W * 0.6, 0.6, 1.4, dark, 0, 1.2, -0.5));
      g.add(box(0.1, 1.2, 0.1, 0x222222, 0, 2, -0.8));
    } else {
      const sup = { patrol: [0.6, 1.4, 0.25], corvette: [0.55, 2.4, 0.3], frigate: [0.6, 3.2, 0.34], destroyer: [0.65, 3.8, 0.36] }[top] || [0.6, 2, 0.3];
      const sw = W * sup[0], sh = sup[1], sl = L * sup[2];
      g.add(box(sw, sh, sl, 0x6a6f74, 0, 1 + sh / 2, -L * 0.08));
      g.add(box(sw * 0.8, sh * 0.5, sl * 0.4, 0x6a6f74, 0, 1 + sh + sh * 0.25, -L * 0.04));
      g.add(box(sw * 0.82, 0.25, 0.1, 0x22282c, 0, 1 + sh * 0.85, -L * 0.08 + sl / 2));
      const mast = box(0.2, sh * 1.3, 0.2, 0x3a3d40, 0, 1 + sh * 1.6, -L * 0.1); g.add(mast);
      mast.add(box(1.6, 0.12, 0.12, 0x3a3d40, 0, sh * 0.3, 0));
      if (top !== 'patrol') { const r = box(1.4, 0.5, 0.1, 0x2a2d30, 0, 1 + sh * 2.3, -L * 0.1); g.add(r); g.userData.radar = r; }
      if (top === 'frigate' || top === 'destroyer') { g.add(box(W * 0.5, 0.3, L * 0.12, 0x3a3d40, 0, 1.1, L * 0.12)); g.add(box(W * 0.5, 0.3, L * 0.1, 0x3a3d40, 0, 1.1, -L * 0.32)); }
      if (top !== 'corvette' && top !== 'patrol') g.add(box(sw * 0.6, 1, 1.6, 0x5a5e62, 0, 1.5, -L * 0.3));
      // tourelle avant
      turret.position.set(0, 1.25, L * 0.24);
      const big = top === 'destroyer' || top === 'corvette';
      turret.add(box(big ? 1.6 : 0.9, big ? 0.8 : 0.5, big ? 1.8 : 0.9, 0x6a6f74));
      const b = cyl(0.1, big ? 0.14 : 0.08, big ? 3 : 1.6, dark); b.rotation.x = Math.PI / 2; b.position.set(0, 0.15, big ? 2 : 1.1); turret.add(b);
      muzzle = [L * 0.24 + (big ? 3.5 : 2), 1.6];
    }
  }
  g.add(turret);
  g.userData.turret = turret; g.userData.muzzle = muzzle;
  g.scale.setScalar(top === 'usv' ? 0.9 : 0.85);
  return g;
}

// ---------- Bâtiments destructibles ----------
// Retourne { group, chunks, core } ; chaque chunk est un mesh détachable.
export function makeStructure(type, faction) {
  const THREE = G.THREE;
  const g = new THREE.Group();
  const chunks = [];
  const add = (m, parent = g) => { parent.add(m); chunks.push(m); return m; };
  const team = faction ? faction.color : 0xb03030;

  const walls = (w, d, h, floors, wallCol, opt = {}) => {
    const fh = h / floors, t = 0.45, seg = opt.seg || 2.6;
    const winC = opt.win ?? 0x2d3440;
    for (let f = 0; f < floors; f++) {
      const y = f * fh + fh / 2;
      for (const side of [0, 1, 2, 3]) {
        const along = side < 2 ? w : d;
        const n = Math.max(1, Math.round(along / seg)), sl = along / n;
        for (let s = 0; s < n; s++) {
          const o = -along / 2 + sl * (s + 0.5);
          const p = side < 2 ? box(sl, fh, t, wallCol) : box(t, fh, sl, wallCol);
          const off = (side < 2 ? d : w) / 2 - t / 2;
          if (side === 0) p.position.set(o, y, off);
          if (side === 1) p.position.set(o, y, -off);
          if (side === 2) p.position.set(off, y, o);
          if (side === 3) p.position.set(-off, y, o);
          if (opt.windows !== false && s % 2 === (n % 2 ? 1 : 0) && fh > 1.8) {
            const win = side < 2 ? box(sl * 0.45, fh * 0.42, t + 0.06, winC) : box(t + 0.06, fh * 0.42, sl * 0.45, winC);
            win.position.set(0, fh * 0.08, 0); win.castShadow = false; p.add(win);
          }
          add(p);
        }
      }
      if (f > 0) add(box(w - 0.9, 0.25, d - 0.9, 0x6d6a66, 0, f * fh, 0));
    }
  };
  const flatRoof = (w, d, h, col) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(box(w / 2, 0.35, d / 2, col, sx * w / 4, h + 0.17, sz * d / 4));
  };
  const pitchedRoof = (w, d, h, col, pitch = 0.6) => {
    const rh = (w / 2) * Math.tan(pitch);
    const slant = (w / 2) / Math.cos(pitch) + 0.3;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const r = box(slant, 0.25, d / 2 + 0.3, col, sx * w / 4, h + rh / 2, sz * (d / 4 + 0.075));
      r.rotation.z = -sx * pitch; add(r);
    }
    // pignons
    for (const sz of [-1, 1]) {
      const shape = new THREE.Shape(); shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(0, rh); shape.lineTo(-w / 2, 0);
      const gm = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false }), mat(0x8a8276));
      gm.position.set(0, h, sz * (d / 2) - (sz > 0 ? 0.4 : 0)); gm.castShadow = true; add(gm);
    }
    return rh;
  };
  const core = (w, d, h, col = 0x2a2724) => { const c = box(w - 1, h - 0.1, d - 1, col, 0, h / 2, 0); g.add(c); return c; };

  let c, info = {};
  switch (type) {
    case 'hq': {
      const w = 12, d = 12, h = 7;
      c = core(w, d, h);
      walls(w, d, h, 2, 0x77746c, { win: 0x22272c });
      flatRoof(w, d, h, 0x6f6c66);
      // signature de faction sur le toit (planche artistique)
      if (faction?.id === 'nato') {
        add(box(2.4, 1.6, 2.4, 0x6a6862, 2.5, h + 1.0, -2));
        const dome = add(new THREE.Mesh(new THREE.SphereGeometry(1.7, 14, 10), mat(0xb9bcbc))); dome.position.set(2.5, h + 2.6, -2); dome.castShadow = true;
      } else if (faction?.id === 'russia') {
        add(box(1.6, 1.4, 1.6, 0x6a6862, 2.5, h + 0.9, -2));
        const lat = new THREE.Group(); lat.position.set(2.5, h + 3, -2); lat.rotation.x = -0.4;
        for (let k = -2; k <= 2; k++) { lat.add(box(0.1, 3, 0.1, 0x3c3d3c, k * 0.7, 0, 0)); lat.add(box(3, 0.1, 0.1, 0x3c3d3c, 0, k * 0.7, 0)); }
        add(lat);
      } else {
        add(box(3, 1.4, 3, 0x7d7a73, 2.5, h + 1.0, -2));
        for (const [dx, dz] of [[2.5, -2], [3.8, 2.5]]) {
          const dish = add(new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 6, 0, Math.PI * 2, 0, 1.1), mat(0xa9aaa6, { side: THREE.DoubleSide })));
          dish.position.set(dx, h + 2.3, dz); dish.rotation.x = -2.2; dish.castShadow = true;
        }
      }
      const pole = add(box(0.15, 5, 0.15, 0xdddddd, -4, h + 2.6, -4));
      const flag = box(1.8, 1.1, 0.05, team, 0.95, 1.8, 0); pole.add(flag);
      const ant = add(box(0.12, 4, 0.12, 0x444444, 3.5, h + 2.2, 3.5));
      ant.add(box(1.4, 0.1, 0.1, 0x444444, 0, 1.2, 0));
      for (const s of [-1, 1]) add(box(w + 0.2, 0.3, 0.6, team, 0, h - 0.2, s * (d / 2 + 0.05)));
      break;
    }
    case 'barracks': {
      const w = 10, d = 8, h = 4;
      c = core(w, d, h);
      walls(w, d, h, 1, 0x625e4a, { win: 0x22251f });
      pitchedRoof(w, d, h, 0x4f5a42, 0.35);
      for (let k = -2; k <= 2; k++) add(box(1.1, 0.5, 0.7, 0xb5a77d, k * 1.2, 0.25, d / 2 + 1.4));
      add(box(w + 0.1, 0.35, 0.2, team, 0, h - 0.6, d / 2 + 0.05));
      break;
    }
    case 'quarters': {
      // baraquements : deux longs dortoirs bas, toit de tôle
      const w = 10, d = 8, h = 3;
      c = core(w, d, h);
      for (const s of [-1, 1]) {
        const hut = add(cyl(1.9, 1.9, w - 1, 0x4f5a42, 12, 1, false, 0, Math.PI)); hut.rotation.z = Math.PI / 2; hut.rotation.y = 0; hut.position.set(0, 1.2, s * 2);
        add(box(w - 1, 1.2, 3.8, 0x625e4a, 0, 0.6, s * 2));
        add(box(0.15, 2.6, 3.6, 0x56523f, w / 2 - 0.5, 1.3, s * 2)); add(box(0.15, 2.6, 3.6, 0x56523f, -w / 2 + 0.5, 1.3, s * 2));
        add(box(0.2, 1.8, 0.9, 0x2b2a26, w / 2 - 0.4, 0.9, s * 2));
      }
      add(box(w - 0.6, 0.25, 0.2, team, 0, 1.4, d / 2 - 0.05));
      break;
    }
    case 'vhangar': {
      // hangar à véhicules : halle basse, trois portes ouvertes en façade
      const w = 14, d = 10, h = 5;
      c = core(w, d, h);
      walls(w, d, h, 1, 0x5f6058, { win: 0x23272a, seg: 3.5 });
      pitchedRoof(w, d, h, 0x4a4d4a, 0.22);
      for (let k = -1; k <= 1; k++) { add(box(3.6, 3.6, 0.3, 0x1c1c1b, k * 4.3, 1.8, d / 2 + 0.08)); add(box(3.8, 0.3, 0.4, 0xb59a3a, k * 4.3, 3.75, d / 2 + 0.12)); }
      add(box(w + 0.1, 0.35, 0.2, team, 0, h - 0.4, d / 2 + 0.1));
      break;
    }
    case 'ahangar': {
      // hangar d'aviation : grande voûte, porte large, tarmac devant
      const w = 16, d = 12;
      c = box(w, 0.3, d, 0x3e3e3c, 0, 0.15, 0); g.add(c);
      const hg = add(cyl(5.2, 5.2, d - 3, 0x5c5f58, 18)); hg.rotation.x = Math.PI / 2; hg.position.set(0, 0, -1.5);
      add(box(9.6, 4.6, 0.25, 0x2a2b29, 0, 2.3, d / 2 - 2.9));
      add(box(10.6, 0.35, 0.3, team, 0, 4.8, d / 2 - 2.85));
      for (const s of [-1, 1]) add(box(0.3, 0.06, 2.6, 0xb0aa98, s * 3, 0.33, d / 2 - 1.4));
      break;
    }
    case 'factory': {
      const w = 14, d = 11, h = 7;
      c = core(w, d, h);
      walls(w, d, h, 2, 0x6c675e, { win: 0x262b31, seg: 2.8 });
      for (let k = 0; k < 4; k++) {
        const r = add(box(w / 4, 0.3, d + 0.4, 0x5e6266, -w / 2 + w / 8 + k * w / 4, h + 0.8, 0)); r.rotation.z = 0.35;
      }
      const ch = add(cyl(0.6, 0.8, 6, 0x6a5a50)); ch.position.set(w / 2 - 1.5, h + 3, -d / 2 + 1.5);
      add(box(5, 4.2, 0.3, 0x3a3a3a, 0, 2.1, d / 2 + 0.1));
      add(box(w + 0.1, 0.4, 0.2, team, 0, h - 0.5, d / 2 + 0.1));
      break;
    }
    case 'derrick': {
      c = box(3, 0.8, 3, 0x3a3634, 0, 0.4, 0); g.add(c);
      const legH = 9;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const l = add(box(0.25, legH, 0.25, 0x5a5552, sx * 1.4, legH / 2, sz * 1.4));
        l.rotation.z = -sx * 0.1; l.rotation.x = sz * 0.1;
      }
      for (let k = 1; k < 4; k++) add(box(2.6 - k * 0.3, 0.18, 2.6 - k * 0.3, 0x5a5552, 0, k * 2.3, 0));
      add(box(0.8, 0.8, 0.8, team, 0, legH + 0.3, 0));
      const tank = add(cyl(1.0, 1.0, 2.2, 0x8a8f94, 12)); tank.position.set(2.4, 1.1, 1.8);
      const tank2 = add(cyl(1.0, 1.0, 2.2, 0x8a8f94, 12)); tank2.position.set(-2.4, 1.1, 1.8);
      info.pump = add(box(4, 0.35, 0.4, 0x222222, 0, 2.4, -2.2));
      add(box(0.4, 2.2, 0.4, 0x333333, 0, 1.1, -2.2));
      break;
    }
    case 'helipad': {
      c = box(12, 0.6, 12, 0x4a4946, 0, 0.3, 0); g.add(c);
      for (const [x, z] of [[-5.5, -5.5], [5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]]) add(box(1, 0.7, 1, 0x6a6862, x, 0.35, z));
      // grand « H » au sol
      add(box(0.8, 0.08, 6, 0xb0aa98, -2, 0.64, 0)); add(box(0.8, 0.08, 6, 0xb0aa98, 2, 0.64, 0)); add(box(3.2, 0.08, 0.8, 0xb0aa98, 0, 0.64, 0));
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; add(box(1.2, 0.08, 0.4, team, Math.cos(a) * 4.8, 0.64, Math.sin(a) * 4.8)).rotation.y = -a; }
      // tour de contrôle
      add(box(2.4, 5, 2.4, 0x5e5b54, -7.5, 2.5, -4.5));
      add(box(3.2, 1.4, 3.2, 0x2a3033, -7.5, 5.7, -4.5));
      add(box(3.4, 0.3, 3.4, team, -7.5, 6.55, -4.5));
      const mast = add(box(0.12, 3, 0.12, 0x333333, -7.5, 8.2, -4.5)); mast.add(box(1, 0.1, 0.1, 0x333333, 0, 1, 0));
      break;
    }
    case 'turret': {
      c = box(3, 1.3, 3, 0x6b6964, 0, 0.65, 0); g.add(c);
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const b = add(box(1.3, 1.4, 0.4, 0x8a877f, Math.cos(ang) * 1.85, 0.7, Math.sin(ang) * 1.85)); b.rotation.y = -ang + Math.PI / 2;
      }
      const top = new THREE.Group(); top.position.set(0, 1.6, 0);
      top.add(box(1.8, 0.8, 2, 0x55574f));
      top.add(box(1.84, 0.12, 0.5, team, 0, 0.3, -0.7));
      const barrel = cyl(0.12, 0.14, 3, 0x333333); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.1, 2.2); top.add(barrel);
      add(top); info.top = top;
      break;
    }
    case 'power': {     // centrale : tour de refroidissement, transformateurs
      const w = 7, d = 10, h = 5, bx0 = -2.5;
      c = core(w, d, h); c.position.x = bx0;
      const n0 = chunks.length;
      walls(w, d, h, 1, 0x6a665e, { win: 0x23272a });
      flatRoof(w, d, h, 0x55524e);
      for (const ch of chunks.slice(n0)) ch.position.x += bx0;
      const tw = add(cyl(2.2, 2.9, 9, 0x8a8780, 14)); tw.position.set(3.2, 4.5, -1.5);
      add(cyl(2.25, 2.25, 0.6, team, 14)).position.set(3.2, 8.2, -1.5);
      info.smoke = [[3.2, 9.5, -1.5]];
      for (const z of [2.5, 4]) { add(box(1.6, 1.6, 1.2, 0x4a4c48, 3, 0.8, z)); add(box(0.15, 2.4, 0.15, 0x333333, 4.2, 1.2, z)); }
      break;
    }
    case 'depot': {
      const w = 12, d = 9, h = 4;
      c = core(w, d * 0.5, h);
      c.position.z = -d / 4;
      for (let k = 0; k < 5; k++) add(box(2.2, h, 0.4, 0x5d594c, -w / 2 + 1.1 + k * 2.45, h / 2, -d / 2 + 0.2));
      for (let k = 0; k < 4; k++) { const r = add(box(w / 4, 0.25, d * 0.62, 0x4e5a44, -w / 2 + w / 8 + k * w / 4, h + 0.3, -d / 4)); r.rotation.z = 0.25; }
      for (let k = 0; k < 6; k++) add(box(1.4, 1, 1.4, [0x5b5a3e, 0x4a5236, 0x6a5e44][k % 3], -4 + (k % 3) * 1.8, 0.5 + Math.floor(k / 3) * 1, 2.4));
      for (let k = 0; k < 4; k++) add(cyl(0.45, 0.45, 1.2, 0x3e4a3a, 8)).position.set(2.6 + (k % 2) * 1.1, 0.6, 2 + Math.floor(k / 2) * 1.1);
      add(box(w + 0.1, 0.3, 0.2, team, 0, h - 0.4, d / 4 + 0.1));
      break;
    }
    case 'research': {
      const w = 12, d = 12, h = 6;
      c = core(w, d, h);
      walls(w, d, h, 2, 0x7c7a74, { win: 0x2a3a44 });
      flatRoof(w, d, h, 0x5e5c58);
      const dome = add(new THREE.Mesh(new THREE.SphereGeometry(3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xa8aaa6))); dome.position.set(-1.5, h + 0.3, -1); dome.castShadow = true;
      add(box(0.6, 3, 0.6, 0x444444, 3.5, h + 1.5, 3));
      add(box(w + 0.2, 0.3, 0.6, team, 0, h - 0.2, d / 2 + 0.05));
      break;
    }
    case 'intel': {
      const w = 12, d = 10, h = 5;
      c = core(w, d, h);
      walls(w, d, h, 2, 0x6e6c66, { win: 0x1f2428 });
      flatRoof(w, d, h, 0x55534f);
      const tower = add(box(1.8, 6, 1.8, 0x5e5c58, 3.5, h + 3, -2));
      if (faction?.id === 'russia') {
        const lat = new THREE.Group(); lat.position.set(3.5, h + 8, -2);
        for (let k = -3; k <= 3; k++) { lat.add(box(0.1, 4.6, 0.1, 0x3c3d3c, k * 0.7, 0, 0)); lat.add(box(4.6, 0.1, 0.1, 0x3c3d3c, 0, k * 0.7, 0)); }
        add(lat); info.spin = lat;
      } else {
        const dish = add(new THREE.Mesh(new THREE.SphereGeometry(faction?.id === 'nato' ? 2.6 : 2.2, 14, 8, 0, Math.PI * 2, 0, faction?.id === 'nato' ? Math.PI : 1.1), mat(faction?.id === 'nato' ? 0xc4c6c4 : 0xa9aaa6, { side: THREE.DoubleSide })));
        dish.position.set(3.5, h + 7.5, -2); if (faction?.id !== 'nato') { dish.rotation.x = -2.1; info.spin = dish; } dish.castShadow = true;
      }
      for (const [x, z] of [[-4, 3], [-2, 3]]) add(box(0.12, 4, 0.12, 0x444444, x, h + 2, z));
      add(box(w + 0.2, 0.3, 0.6, team, 0, h - 0.2, d / 2 + 0.05));
      break;
    }
    case 'repair': {
      const w = 14, d = 12, h = 6;
      c = core(4, 4, 2); c.position.set(-w / 2 + 2, 1, -d / 2 + 2);
      for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) add(box(0.5, h, 0.5, 0x5e5c58, sx * (w / 2 - 0.3), h / 2, -d / 2 + 1 + k * (d - 2) / 3));
      for (let k = 0; k < 4; k++) { const r = add(box(w + 0.6, 0.25, d / 4, 0x59605a, 0, h + 0.2, -d / 2 + d / 8 + k * d / 4)); }
      add(box(w, 0.4, 0.5, 0xb59a3a, 0, h - 0.6, 0));
      add(box(0.8, 0.8, 0.8, 0x333333, 2, h - 1.2, 0));
      add(box(w + 0.6, 0.4, 0.3, team, 0, h + 0.5, d / 2));
      break;
    }
    case 'airbase': {
      const w = 34, d = 16;
      c = box(w, 0.4, 7, 0x3e3e3c, 0, 0.2, 3.5); g.add(c);
      for (let k = 0; k < 8; k++) add(box(2.2, 0.06, 0.3, 0xb0aa98, -w / 2 + 3 + k * 4.2, 0.43, 3.5));
      // hangar en demi-cylindre
      const hg = add(cyl(4, 4, 10, 0x5c5f58, 16)); hg.rotation.x = Math.PI / 2; hg.position.set(-9, 0, -4);
      hg.castShadow = true;
      add(box(8.2, 4, 0.2, 0x3a3a36, -9, 2, 1));
      add(box(2.4, 6, 2.4, 0x5e5b54, 8, 3, -5));
      add(box(3.4, 1.4, 3.4, 0x2a3033, 8, 6.7, -5));
      add(box(3.6, 0.3, 3.6, team, 8, 7.55, -5));
      add(box(6, 2, 4, 0x56544e, 1, 1, -5));
      break;
    }
    case 'shipyard': {
      const w = 14, d = 12, h = 6;
      c = core(w, d * 0.6, h); c.position.z = -d * 0.2;
      walls(w, d * 0.6, h, 1, 0x666259, { win: 0x23272a, seg: 3.5 });
      for (const ch of chunks) ch.position.z -= d * 0.2;
      for (let k = 0; k < 4; k++) { const r = add(box(w / 4, 0.3, d * 0.64, 0x505a5e, -w / 2 + w / 8 + k * w / 4, h + 0.7, -d * 0.2)); r.rotation.z = 0.3; }
      // quai et grue au-dessus de l'eau
      for (const sx of [-4, 4]) add(box(2.4, 1.6, 16, 0x5c5a55, sx, -0.2, d / 2 + 6));
      const crane = add(box(0.8, 12, 0.8, 0xb59a3a, 4, 6, d / 2 + 2));
      crane.add(box(0.6, 0.6, 12, 0xb59a3a, 0, 5.5, 4));
      add(box(w + 0.1, 0.4, 0.2, team, 0, h - 0.5, d * 0.1));
      break;
    }
    case 'bunker': {
      c = box(5, 2.2, 5, 0x5e5c56, 0, 1.1, 0); g.add(c);
      for (let a = 0; a < 4; a++) { const ang = a * Math.PI / 2; const p = add(box(5.6, 0.5, 1.2, 0x6c6a62, Math.sin(ang) * 2.4, 2.3, Math.cos(ang) * 2.4)); p.rotation.y = ang; }
      add(box(5.4, 0.3, 5.4, 0x55534d, 0, 2.6, 0));
      for (let a = 0; a < 4; a++) { const ang = a * Math.PI / 2; const sl = box(2.4, 0.3, 0.1, 0x111111, Math.sin(ang) * 2.52, 1.5, Math.cos(ang) * 2.52); sl.rotation.y = ang; g.add(sl); }
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; add(box(1.1, 0.5, 0.6, 0x8a7d5c, Math.cos(a) * 3.4, 0.25, Math.sin(a) * 3.4)).rotation.y = -a; }
      add(box(1, 0.2, 1, team, 0, 2.8, 0));
      break;
    }
    case 'aasite': case 'coastal': {
      const aa = type === 'aasite';
      c = box(aa ? 4 : 6, 1, aa ? 4 : 6, 0x6b6964, 0, 0.5, 0); g.add(c);
      for (let a = 0; a < 8; a++) { const ang = (a / 8) * Math.PI * 2, r = aa ? 2.6 : 3.6; const b = add(box(1.6, 1.2, 0.5, 0x8a877f, Math.cos(ang) * r, 0.6, Math.sin(ang) * r)); b.rotation.y = -ang + Math.PI / 2; }
      const top = new THREE.Group(); top.position.set(0, 1.2, 0);
      if (aa) {
        top.add(box(1.4, 0.6, 1.4, 0x55574f));
        const pv = new THREE.Group(); pv.rotation.x = -0.7; pv.position.y = 0.6;
        for (const sx of [-0.45, 0.45]) for (const sy of [0, 0.5]) { const t = cyl(0.2, 0.2, 2.6, 0x5a5d52, 8); t.rotation.x = Math.PI / 2; t.position.set(sx, sy, 0.4); pv.add(t); }
        top.add(pv);
      } else {
        top.add(box(3, 1.4, 3.4, 0x5a5c55, 0, 0.5, 0));
        const b = cyl(0.2, 0.26, 6, 0x333333); b.rotation.x = Math.PI / 2; b.position.set(0, 0.7, 4.4); top.add(b);
      }
      top.add(box(1.5, 0.12, 0.4, team, 0, aa ? 0.35 : 1.25, -0.8));
      add(top); info.top = top;
      break;
    }
    case 'wire': {
      c = box(0.1, 0.1, 0.1, 0x333333, 0, 0, 0); g.add(c);
      for (let k = 0; k < 5; k++) { const x = -3.6 + k * 1.8; add(box(0.12, 1.4, 0.12, 0x4a3c2c, x, 0.7, 0)); }
      for (let k = 0; k < 6; k++) { const coil = add(new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 4, 10), mat(0x6a6a66))); coil.position.set(-3.6 + k * 1.45, 0.7, 0); coil.rotation.y = Math.PI / 2; }
      add(box(7.6, 0.05, 0.05, 0x6a6a66, 0, 1.1, 0)); add(box(7.6, 0.05, 0.05, 0x6a6a66, 0, 0.45, 0));
      info.noFound = true;
      break;
    }
    case 'wall': {
      c = box(0.1, 0.1, 0.1, 0x333333, 0, 0, 0); g.add(c);
      for (let k = 0; k < 4; k++) add(box(1.9, 2.4, 0.9, 0x8a877f, -3 + k * 2, 1.2, 0));
      for (let k = 0; k < 4; k++) add(box(1.6, 0.3, 1.2, 0x75726a, -3 + k * 2, 0.15, 0));
      info.noFound = true;
      break;
    }
    case 'mines': {
      c = box(0.1, 0.05, 0.1, 0x333333, 0, 0, 0); g.add(c);
      for (let k = 0; k < 12; k++) add(cyl(0.3, 0.35, 0.15, 0x3b3a32, 8)).position.set(rand(-4.5, 4.5), 0.07, rand(-4.5, 4.5));
      add(box(0.08, 1, 0.08, 0x6a5a3a, -5, 0.5, -5)); add(box(0.6, 0.4, 0.04, 0xb0a040, -5, 0.9, -5));
      info.noFound = true;
      break;
    }
    case 'silo': {
      c = box(12, 1.6, 12, 0x5a5854, 0, 0.8, 0); g.add(c);
      for (const sd of [-1, 1]) { const door = add(box(3.4, 0.3, 6.8, 0x6a6a64, sd * 1.75, 1.75, 0)); door.userData.door = sd; (info.doors ||= []).push(door); }
      add(cyl(3.6, 3.6, 0.15, 0xb0a040, 24)).position.set(0, 1.62, 0);
      for (const [x, z] of [[-5, -5], [5, 5]]) add(box(1.5, 2.5, 1.5, 0x4e4c48, x, 1.25, z));
      add(box(1.2, 0.2, 12.2, team, 5.6, 1.7, 0));
      break;
    }
    case 'laser': {
      c = box(10, 2, 10, 0x55534f, 0, 1, 0); g.add(c);
      add(cyl(2.4, 3.4, 9, 0x6e6c66, 10)).position.set(0, 6.5, 0);
      const head = add(new THREE.Group()); head.position.set(0, 11.5, 0);
      head.add(box(3.2, 2.2, 3.2, 0x4a4c50));
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.3, 16), new THREE.MeshBasicMaterial({ color: 0xff3a2a })); lens.position.y = 1.2; head.add(lens);
      for (let a = 0; a < 4; a++) { const ang = a * Math.PI / 2; add(box(0.4, 9, 0.4, 0x3a3a3a, Math.cos(ang) * 4.2, 4.5, Math.sin(ang) * 4.2)).rotation.z = Math.cos(ang) * 0.2; }
      add(box(10.2, 0.3, 0.6, team, 0, 1.9, 5));
      info.lens = lens;
      break;
    }
    case 'missiles': {
      c = box(14, 1, 10, 0x5a5854, 0, 0.5, 0); g.add(c);
      const rack = new THREE.Group(); rack.position.set(0, 1.4, 0); rack.rotation.x = -0.4;
      for (let k = 0; k < 6; k++) { const t = cyl(0.45, 0.45, 7, 0x5c5e57, 10); t.rotation.x = Math.PI / 2; t.position.set(-4 + (k % 3) * 2, Math.floor(k / 3) * 1.1, 0); rack.add(t); }
      add(rack);
      add(box(3, 2.5, 3, 0x4e4c48, 5.5, 1.25, -3.5));
      add(box(14.2, 0.3, 0.4, team, 0, 1.05, 5));
      break;
    }
    case 'house': {
      const w = rand(6, 8.5), d = rand(5.5, 7.5), floors = Math.random() < 0.6 ? 2 : 1, h = floors * 2.9;
      const plaster = [0x9c958a, 0x8e8678, 0x85827a, 0xa39b8c, 0x8a7a66, 0x7d8478][Math.floor(rand(0, 6))];
      c = core(w, d, h, 0x3a3532);
      walls(w, d, h, floors, plaster, { win: 0x23272a, seg: 2.2 });
      const roof = [0x5b4a40, 0x4a4d50, 0x6a5040, 0x3c3e40, 0x5e3f33][Math.floor(rand(0, 5))];
      const rh = pitchedRoof(w, d, h, roof, 0.62);
      add(box(0.7, 2, 0.7, 0x5e5249, w * 0.22, h + rh * 0.7, d * 0.15));
      info.w = w; info.d = d;
      break;
    }
    case 'block': {   // immeuble de type khrouchtchevka, 5 étages
      const w = 20, d = 10, h = 14;
      c = core(w, d, h, 0x2c2a28);
      const conc = [0x7f7d77, 0x8a867e, 0x75736d][Math.floor(rand(0, 3))];
      walls(w, d, h, 5, conc, { win: 0x1e2124, seg: 2.5 });
      flatRoof(w, d, h, 0x4a4846);
      for (let f = 1; f < 5; f++) for (const bx of [-6, 0, 6]) add(box(2.4, 0.18, 1.1, 0x6b6964, bx, f * 2.8 - 0.2, d / 2 + 0.55));
      for (const ex of [-4, 4]) add(box(0.9, 1.5, 0.9, 0x55524e, ex, h + 0.9, 0));
      break;
    }
    case 'church': {   // église orthodoxe à bulbes
      const w = 9, d = 14, h = 7;
      c = core(w, d, h, 0x2c2a28);
      walls(w, d, h, 1, 0xa7a39a, { win: 0x1e2124, seg: 2.4 });
      pitchedRoof(w, d, h, 0x3f4a44, 0.5);
      const onion = (x, z, y, r, hh) => {
        add(cyl(r * 0.8, r * 0.8, hh, 0xa7a39a, 10)).position.set(x, y + hh / 2, z);
        const b = add(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat(0x48564c))); b.position.set(x, y + hh + r * 0.7, z); b.scale.y = 1.25; b.castShadow = true;
        const sp = add(new THREE.Mesh(new THREE.ConeGeometry(r * 0.5, r * 1.4, 10), mat(0x8a7a4a))); sp.position.set(x, y + hh + r * 2.1, z);
        add(box(0.08, 1.2, 0.08, 0x8a7a4a, x, y + hh + r * 3.2, z)); add(box(0.6, 0.08, 0.08, 0x8a7a4a, x, y + hh + r * 3.3, z));
      };
      onion(0, -d / 2 + 2, h, 1.6, 4.5);    // clocher
      onion(0, 2, h + 1.5, 1.2, 1.2);
      break;
    }
    case 'plant': {    // usine soviétique désaffectée, deux cheminées
      const w = 24, d = 14, h = 9;
      c = core(w, d, h, 0x2a2826);
      walls(w, d, h, 2, 0x6d6660, { win: 0x1b1e20, seg: 3 });
      for (let k = 0; k < 4; k++) { const r = add(box(w / 4, 0.3, d + 0.4, 0x4e4f50, -w / 2 + w / 8 + k * w / 4, h + 0.9, 0)); r.rotation.z = 0.35; }
      for (const [x, ch] of [[w / 2 - 3, 22], [w / 2 - 7, 18]]) {
        const st = add(cyl(0.9, 1.3, ch, 0x6e5f55, 10)); st.position.set(x, ch / 2, -d / 2 - 2);
        add(cyl(0.95, 0.95, 0.9, 0x8a3a2e, 10)).position.set(x, ch - 1.5, -d / 2 - 2);
        info.smoke = (info.smoke || []).concat([[x, ch + 0.5, -d / 2 - 2]]);
      }
      add(box(8, 5, 0.3, 0x3a3a3a, -4, 2.5, d / 2 + 0.1));
      break;
    }
    case 'barn': {    // hangar agricole en tôle
      const w = 14, d = 8, h = 4.5;
      c = core(w, d, h, 0x2c2a28);
      walls(w, d, h, 1, 0x6e6a60, { windows: false, seg: 3.5 });
      pitchedRoof(w, d, h, 0x5a4a3e, 0.3);
      const silo = add(cyl(1.6, 1.6, 9, 0x77756f, 12)); silo.position.set(w / 2 + 2.5, 4.5, 0);
      break;
    }
  }
  for (const ch of chunks) {
    ch.userData.home = { p: ch.position.clone(), q: ch.quaternion.clone(), parent: ch.parent };
  }
  return { group: g, chunks, core: c, info };
}

export function makeRing(radius, color) {
  const THREE = G.THREE;
  const m = new THREE.Mesh(new THREE.RingGeometry(radius * 0.88, radius, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
