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
function cyl(rt, rb, h, color, seg = 8) {
  const m = new G.THREE.Mesh(new G.THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
  m.castShadow = true; return m;
}

// ---------- Infanterie ----------
export function makeSoldier(faction, kind) {
  const THREE = G.THREE, F = faction;
  const g = new THREE.Group();
  const uni = F.camo, skin = 0xc9a27e, dark = 0x2b2b2b;
  const parts = {};
  const torso = box(0.55, 0.7, 0.32, uni, 0, 1.15, 0); parts.torso = torso;
  const vest = box(0.6, 0.45, 0.36, mat(F.color), 0, 1.2, 0); vest.scale.set(1, 1, 1); torso.add(vest); vest.position.set(0, 0.05, 0);
  vest.material = mat(new THREE.Color(F.camo).multiplyScalar(0.75).getHex());
  const band = box(0.62, 0.08, 0.38, F.color, 0, 0.12, 0); torso.add(band);
  const head = new THREE.Group(); head.position.set(0, 1.68, 0);
  const face = box(0.3, 0.3, 0.3, skin); head.add(face);
  const helmet = box(0.38, 0.16, 0.38, mat(new THREE.Color(F.camo).multiplyScalar(0.85).getHex()), 0, 0.15, 0); head.add(helmet);
  parts.head = head;
  const mkLimb = (x, y, len, w, color) => {
    const p = new THREE.Group(); p.position.set(x, y, 0);
    const b = box(w, len, w, color, 0, -len / 2, 0); p.add(b);
    return p;
  };
  parts.legL = mkLimb(-0.15, 0.8, 0.8, 0.22, uni);
  parts.legR = mkLimb(0.15, 0.8, 0.8, 0.22, uni);
  parts.armL = mkLimb(-0.36, 1.45, 0.65, 0.17, uni);
  parts.armR = mkLimb(0.36, 1.45, 0.65, 0.17, uni);
  parts.armL.rotation.x = -1.1; parts.armR.rotation.x = -0.9;
  const gun = new THREE.Group();
  if (kind === 'rocket') {
    const tube = cyl(0.11, 0.11, 1.4, 0x3b4232); tube.rotation.x = Math.PI / 2; gun.add(tube);
    gun.position.set(0.28, 1.62, 0.1);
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

// ---------- Blindés ----------
export function makeVehicle(faction, kind) {
  const THREE = G.THREE, F = faction;
  const g = new THREE.Group();
  const body = new THREE.Color(F.camo).getHex();
  const dark = new THREE.Color(F.camo).multiplyScalar(0.6).getHex();
  const hull = new THREE.Group(); g.add(hull);
  const L = kind === 'arty' ? 5.6 : 5.2, W = 3.0;
  hull.add(box(W * 0.92, 0.75, L, body, 0, 0.95, 0));
  hull.add(box(W * 0.8, 0.3, L * 0.35, body, 0, 1.0, L * 0.5)).rotation.x = -0.5;
  for (const s of [-1, 1]) {
    hull.add(box(0.7, 0.85, L * 1.02, 0x262626, s * W * 0.5, 0.48, 0));
    for (let k = 0; k < 5; k++) { const w = cyl(0.36, 0.36, 0.72, 0x3a3a3a, 10); w.rotation.z = Math.PI / 2; w.position.set(s * W * 0.5, 0.42, -L * 0.4 + k * L * 0.2); hull.add(w); }
  }
  hull.add(box(W * 0.94, 0.08, 0.5, F.color, 0, 1.34, -L * 0.42));
  const turret = new THREE.Group();
  if (kind === 'tank') {
    turret.position.set(0, 1.55, -0.1);
    turret.add(box(2.2, 0.62, 2.5, body, 0, 0, 0));
    turret.add(box(1.6, 0.25, 1.4, F.color, 0, 0.38, -0.3));
    turret.add(box(2.24, 0.1, 0.4, F.color, 0, 0.1, -1.0));
    const barrel = cyl(0.12, 0.14, 3.8, dark); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.05, 3.0); turret.add(barrel);
    const mantlet = box(0.6, 0.45, 0.5, dark, 0, 0.0, 1.3); turret.add(mantlet);
  } else {
    turret.position.set(0, 1.6, -0.9);
    turret.add(box(2.6, 1.25, 3.2, body, 0, 0.3, 0));
    turret.add(box(2.0, 0.14, 2.2, F.color, 0, 0.98, -0.3));
    const pivot = new THREE.Group(); pivot.position.set(0, 0.4, 1.6); pivot.rotation.x = -0.35;
    const barrel = cyl(0.13, 0.17, 5.5, dark); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0, 2.6); pivot.add(barrel);
    turret.add(pivot); turret.userData.pivot = pivot;
  }
  g.add(turret);
  g.userData.turret = turret; g.userData.hull = hull;
  return g;
}

// ---------- Hélicoptères ----------
export function makeHeli(F, factionId) {
  const THREE = G.THREE, g = new THREE.Group();
  const body = new THREE.Color(F.camo).multiplyScalar(0.85).getHex(), dark = 0x262826;
  const coax = factionId === 'russia';            // Ka-52 : rotors coaxiaux, pas de rotor de queue
  g.add(box(1.5, 1.5, 5, body, 0, 0, 0.3));         // fuselage
  g.add(box(1.1, 1.0, 1.6, 0x2c3438, 0, 0.55, 1.7)); // cockpit en tandem
  g.add(box(1.3, 0.9, 1.4, body, 0, 0.3, 3.3)).rotation.x = 0.35;   // nez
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
