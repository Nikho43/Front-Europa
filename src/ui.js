// Interface : caméra, souris/clavier, sélection, ordres, barre latérale, minicarte, barres de vie.
import { G, clamp, rand, hostile, allied } from './state.js';
import { BUILDINGS, FACTIONS, UNITS, BUILD_CATS, CATS, TECH, CAP_OF, CAP_NAMES, CAP_BLD, unitStats } from './config.js';
import { FOW, isExplored } from './fow.js';
import { canPlace, placeBuilding, buildReq, unitReq } from './ai.js';
import { hpFrac, canHit, relOf, capInfo } from './entities.js';
import { NODES, techState, buyTech, powersOf, usePower } from './powers.js';
import { ui as uiSound, setVolume } from './audio.js';
import { mat } from './models.js';
import { togglePause, pauseOpen } from './menu.js';

const $ = id => document.getElementById(id);
let ov, octx, mini, mctx, miniBg;
const keys = new Set();
const mouse = { x: 0, y: 0, down: false, sx: 0, sy: 0, box: false, mid: false, in: false };
let placing = null, placeRot = 0, ghost = null, lastClick = 0, soundOn = true;
const groups = {};
let rallyMarker;

const ICONS = {
  quarters: '<path d="M2 19v-6a6 6 0 0 1 12 0v6zM20 19v-6a6 6 0 0 1 12 0v6z" fill="none" stroke="currentColor" stroke-width="2"/>',
  vhangar: '<path d="M2 19V8l15-5 15 5v11" fill="none" stroke="currentColor" stroke-width="2"/><rect x="6" y="12" width="6" height="7" fill="currentColor"/><rect x="14" y="12" width="6" height="7" fill="currentColor"/><rect x="22" y="12" width="6" height="7" fill="currentColor"/>',
  ahangar: '<path d="M3 19v-5a14 11 0 0 1 28 0v5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="10" y="12" width="14" height="7" fill="currentColor"/>',
  barracks: '<path d="M2 18h30M4 18V9l13-6 13 6v9" fill="none" stroke="currentColor" stroke-width="2"/>',
  factory: '<path d="M2 19V8l8 4V8l8 4V8l8 4V3h4v16z" fill="currentColor"/>',
  derrick: '<path d="M17 2 9 20h16zM12 13h10M14 8h6" fill="none" stroke="currentColor" stroke-width="2"/>',
  turret: '<rect x="8" y="11" width="16" height="9" fill="currentColor"/><rect x="13" y="7" width="8" height="5" fill="currentColor"/><rect x="20" y="8" width="12" height="2" fill="currentColor"/>',
  inf: '<circle cx="17" cy="4" r="3" fill="currentColor"/><path d="M17 7v8m0 0-4 6m4-6 4 6M12 10h12" stroke="currentColor" stroke-width="2.4" fill="none"/>',
  rocket: '<circle cx="15" cy="5" r="3" fill="currentColor"/><path d="M15 8v8m0 0-4 5m4-5 4 5" stroke="currentColor" stroke-width="2.4" fill="none"/><path d="M6 9l22-4" stroke="currentColor" stroke-width="3"/>',
  tank: '<rect x="3" y="13" width="26" height="7" rx="3" fill="currentColor"/><rect x="9" y="8" width="12" height="6" fill="currentColor"/><path d="M20 10h13" stroke="currentColor" stroke-width="2"/>',
  helipad: '<circle cx="17" cy="11" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 6v10M21 6v10M13 11h8" stroke="currentColor" stroke-width="2"/>',
  heli: '<path d="M2 4h30" stroke="currentColor" stroke-width="2"/><path d="M17 4v4" stroke="currentColor" stroke-width="2"/><path d="M8 9h14l4 4-4 4H10zM22 13h10" fill="currentColor" stroke="currentColor" stroke-width="1.5"/>',
  arty: '<rect x="3" y="13" width="26" height="7" rx="3" fill="currentColor"/><rect x="6" y="7" width="13" height="7" fill="currentColor"/><path d="M17 9 33 2" stroke="currentColor" stroke-width="2.4"/>',
  power: '<path d="M19 1 9 12h7l-3 9 11-12h-7z" fill="currentColor"/>',
  def: '<path d="M17 1 4 5v6c0 5 5 9 13 11 8-2 13-6 13-11V5z" fill="none" stroke="currentColor" stroke-width="2"/>',
  super: '<circle cx="17" cy="11" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17" cy="11" r="3" fill="currentColor"/><path d="M17 0v5M17 17v5M6 11h5M23 11h5" stroke="currentColor" stroke-width="2"/>',
  base: '<path d="M3 20V9l7-4v4l7-4v4l7-4v15z" fill="currentColor"/>',
  truck: '<rect x="2" y="7" width="20" height="9" fill="currentColor"/><rect x="22" y="10" width="8" height="6" fill="currentColor"/><circle cx="8" cy="18" r="2.5" fill="currentColor"/><circle cx="25" cy="18" r="2.5" fill="currentColor"/>',
  jet: '<path d="M17 1l2 7 12 6v2l-12-2-1 5 4 2v1h-10v-1l4-2-1-5-12 2v-2l12-6z" fill="currentColor"/>',
  drone: '<path d="M2 10h30M17 7v7M13 14l-4 5M21 14l4 5" stroke="currentColor" stroke-width="2.2" fill="none"/>',
  ship: '<path d="M2 14h30l-4 6H6zM10 14V9h10v5M14 9V4" stroke="currentColor" stroke-width="1.6" fill="currentColor"/>',
  sub: '<ellipse cx="17" cy="14" rx="15" ry="4" fill="currentColor"/><rect x="14" y="6" width="5" height="6" fill="currentColor"/>',
  soldier: '<circle cx="17" cy="4" r="3" fill="currentColor"/><path d="M17 7v8m0 0-4 6m4-6 4 6M12 10h10" stroke="currentColor" stroke-width="2.4" fill="none"/>',
};
function iconOf(key) {
  if (ICONS[key]) return ICONS[key];
  const u = UNITS[key];
  if (u) return u.model === 'soldier' ? ICONS.soldier : u.model === 'jet' ? ICONS.jet : u.model === 'drone' || u.model === 'loiter' ? ICONS.drone : u.model === 'heli' ? ICONS.heli : u.model === 'sub' ? ICONS.sub : u.model === 'ship' ? ICONS.ship : u.model === 'wheeled' ? ICONS.truck : u.top === 'arty' ? ICONS.arty : ICONS.tank;
  const b = BUILDINGS[key];
  return b ? ICONS[b.cat] || ICONS.base : ICONS.base;
}

export function log(msg) {
  const d = document.createElement('div'); d.textContent = msg; $('log').appendChild(d);
  setTimeout(() => d.remove(), 5000);
  while ($('log').children.length > 4) $('log').firstChild.remove();
}

export function initUI() {
  const fac = G.players[G.me].faction; document.body.dataset.fac = fac;
  $('emb-g').innerHTML = { nato: '<circle cx="20" cy="20" r="15" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M20 2 23 17 38 20 23 23 20 38 17 23 2 20 17 17z" fill="currentColor"/>',
    russia: '<path d="M20 3 24.500 15h13l-10.500 7.500 4 12.500L20 27.500 9 35l4-12.500L2.500 15h13z" fill="currentColor"/>',
    china: '<circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 8 22.800 16.500h9L24.500 21.800l2.800 8.700L20 25.200l-7.300 5.300 2.800-8.700-7.300-5.300h9z" fill="currentColor"/>' }[fac] || '';
  G.log = log;
  ov = $('overlay'); octx = ov.getContext('2d');
  mini = $('mini'); mctx = mini.getContext('2d');
  resize(); window.addEventListener('resize', resize);
  const cv = $('game');
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  cv.addEventListener('pointermove', e => { mouse.in = true; mouse.x = e.clientX; mouse.y = e.clientY; });
  cv.addEventListener('pointerleave', () => (mouse.in = false));
  cv.addEventListener('wheel', e => { e.preventDefault(); if (placing) { rotatePlace(Math.sign(e.deltaY) || 1); return; } G.camZoom = clamp(G.camZoom * (1 + Math.sign(e.deltaY) * 0.12), 22, 230); }, { passive: false });
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  mini.addEventListener('contextmenu', e => e.preventDefault());
  mini.addEventListener('pointerdown', miniClick);
  mini.addEventListener('pointermove', e => { if (e.buttons & 1) miniClick(e); });
  $('b-help').onclick = () => { const h = $('help'); h.style.display = h.style.display === 'block' ? 'none' : 'block'; };
  $('b-sound').onclick = () => { soundOn = !soundOn; setVolume(soundOn ? G.opts.vol : 0); $('b-sound').textContent = soundOn ? 'Son' : 'Muet'; };
  $('b-menu').onclick = () => togglePause(true);
  $('rot-l').onclick = () => rotBy(Math.PI / 4);
  $('rot-r').onclick = () => rotBy(-Math.PI / 4);
  $('rot-n').onclick = () => { rotTarget = Math.round(G.camAngle / (Math.PI * 2)) * Math.PI * 2; };
  $('b-tech').onclick = () => toggleTech();
  $('info').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) action(b.dataset.act); });
  $('info').addEventListener('click', e => { const c = e.target.closest('[data-kind]'); if (c) { for (const u of [...G.selection]) if (u.kind !== c.dataset.kind) unselect(u); infoT = 0; } });
  $('tech-close').onclick = () => toggleTech(false);
  buildSidebar();
  buildTech();
  drawMiniBg();
  targetRing = new G.THREE.Mesh(new G.THREE.RingGeometry(0.94, 1, 48), new G.THREE.MeshBasicMaterial({ color: 0xff5030, transparent: true, opacity: 0.8, depthWrite: false }));
  targetRing.rotation.x = -Math.PI / 2; targetRing.visible = false; G.scene.add(targetRing);
  rallyMarker = new G.THREE.Mesh(new G.THREE.ConeGeometry(0.5, 1.6, 6), new G.THREE.MeshBasicMaterial({ color: 0xf0c040 }));
  rallyMarker.rotation.x = Math.PI; rallyMarker.visible = false; G.scene.add(rallyMarker);
}

function resize() {
  ov.width = innerWidth; ov.height = innerHeight;
  if (G.camera) { G.camera.aspect = innerWidth / innerHeight; G.camera.updateProjectionMatrix(); G.renderer.setSize(innerWidth, innerHeight); }
}

// ---------- Caméra ----------
export function updateCamera(dt) {
  const sp = G.camZoom * 1.1 * dt;
  let mx = 0, mz = 0;
  if (keys.has('ArrowUp') || keys.has('KeyW') || keys.has('KeyZ')) mz -= 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) mz += 1;
  if (keys.has('ArrowLeft') || keys.has('KeyA') || keys.has('KeyQ')) mx -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) mx += 1;
  if (mouse.in && !mouse.down && !mouse.mid && !mouse.r) {
    if (mouse.x < 8) mx -= 1; if (mouse.x > innerWidth - 8) mx += 1;
    if (mouse.y < 8) mz -= 1; if (mouse.y > innerHeight - 8) mz += 1;
  }
  if (keys.has('Comma') || keys.has('PageUp')) G.camAngle += dt * 1.6;
  if (keys.has('Period') || keys.has('PageDown')) G.camAngle -= dt * 1.6;
  if (rotTarget !== null) { const d = rotTarget - G.camAngle; G.camAngle += d * Math.min(1, dt * 8); if (Math.abs(d) < 0.002) { G.camAngle = rotTarget; rotTarget = null; } }
  const a = G.camAngle, T = G.terrain;
  G.camTarget.x = clamp(G.camTarget.x + (mx * Math.cos(a) + mz * Math.sin(a)) * sp, -T.half + 10, T.half - 10);
  G.camTarget.z = clamp(G.camTarget.z + (-mx * Math.sin(a) + mz * Math.cos(a)) * sp, -T.half + 10, T.half - 10);
  const z = G.camZoom, ty = Math.max(T.height(G.camTarget.x, G.camTarget.z), 0);
  G.camera.position.set(G.camTarget.x + Math.sin(a) * z * 0.72, ty + z, G.camTarget.z + Math.cos(a) * z * 0.72);
  G.camera.lookAt(G.camTarget.x, ty, G.camTarget.z);
}
let rotTarget = null;
const rotBy = d => { rotTarget = (rotTarget ?? G.camAngle) + d; };
export function centerOn(x, z) { G.camTarget.x = x; G.camTarget.z = z; }

// Rayon souris -> sol
const ndc = { x: 0, y: 0 };
export function groundAt(sx, sy) {
  const THREE = G.THREE, T = G.terrain;
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1), G.camera);
  const o = ray.ray.origin, d = ray.ray.direction;
  let prev = 0;
  for (let t = 0; t < 600; t += 1) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    if (y < T.groundY(x, z)) {
      let lo = prev, hi = t;
      for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2; if (o.y + d.y * m < T.groundY(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m; }
      return { x: o.x + d.x * hi, z: o.z + d.z * hi };
    }
    prev = t;
  }
  return null;
}
const V = () => new G.THREE.Vector3();
function toScreen(x, y, z, v = V()) {
  v.set(x, y, z).project(G.camera);
  return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, front: v.z < 1 };
}
function entityY(e) { return e.isBuilding ? e.y + e.stats.h * 0.5 : e.air ? e.y : e.naval ? G.terrain.waterLevel + 1.5 : G.terrain.groundY(e.x, e.z) + (e.vehicle ? 1.2 : 1) + (e.dropY || 0); }

function pick(sx, sy) {
  let best = null, bd = 1e9;
  const v = V();
  for (const u of G.units) {
    if (u.dead || u.hidden || u.inside) continue;
    const p = toScreen(u.x, entityY(u), u.z, v);
    const d = Math.hypot(p.x - sx, p.y - sy), r = u.vehicle || u.air || u.naval ? 26 : 16;
    if (d < r && d < bd) { bd = d; best = u; }
  }
  if (best) return best;
  const g = groundAt(sx, sy);
  if (!g) return null;
  for (const b of [...G.buildings, ...G.props]) {
    if (!b.dead && !b.hidden && Math.abs(g.x - b.x) < b.w / 2 + 0.5 && Math.abs(g.z - b.z) < b.d / 2 + 0.5) return b;
  }
  // tolérance : bâtiment vu de côté
  for (const b of G.buildings) {
    if (b.dead || b.hidden) continue;
    const p = toScreen(b.x, b.y + b.stats.h * 0.6, b.z, v);
    if (Math.hypot(p.x - sx, p.y - sy) < 40) return b;
  }
  return null;
}

// ---------- Souris ----------
function onDown(e) {
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (G.over) return;
  if (e.button === 1) { mouse.mid = true; mouse.mx = e.clientX; e.preventDefault(); return; }
  if (e.button === 2) { if (armed) { armed = null; infoT = 0; return; } if (targeting) { targeting = null; return; } mouse.r = { sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, drag: false }; return; }
  if (e.button !== 0) return;
  if (targeting) {
    const g = groundAt(e.clientX, e.clientY);
    if (g && usePower(G.me, targeting.id, g.x, g.z)) uiSound('done'); else uiSound('error');
    targeting = null; return;
  }
  if (armed) {
    const g = groundAt(e.clientX, e.clientY), us = [...G.selection].filter(u => u.isUnit && u.owner === G.me && !u.dead);
    if (g) us.forEach(u => { const x = g.x + rand(-3, 3), z = g.z + rand(-3, 3); if (armed === 'patrol') u.setPatrol(x, z); else { u.hold = false; u.amoveTo(x, z); } });
    if (g) { flash(g.x, g.z, armed === 'patrol' ? 0x6ab0ff : 0xff8a40); uiSound('click'); }
    armed = null; infoT = 0; return;
  }
  if (placing) { tryPlace(); return; }
  mouse.down = true; mouse.sx = e.clientX; mouse.sy = e.clientY; mouse.box = false;
}
function onMove(e) {
  if (mouse.mid) { G.camAngle -= (e.clientX - mouse.mx) * 0.008; mouse.mx = e.clientX; rotTarget = null; }
  if (mouse.r) {   // clic droit maintenu : on attrape la carte et on la fait glisser
    if (!mouse.r.drag && Math.hypot(e.clientX - mouse.r.sx, e.clientY - mouse.r.sy) > 6) mouse.r.drag = true;
    if (mouse.r.drag) {
      const a = groundAt(mouse.r.lx, mouse.r.ly), b = groundAt(e.clientX, e.clientY), T = G.terrain;
      mouse.r.lx = e.clientX; mouse.r.ly = e.clientY;
      if (a && b) { G.camTarget.x = clamp(G.camTarget.x + a.x - b.x, -T.half + 10, T.half - 10); G.camTarget.z = clamp(G.camTarget.z + a.z - b.z, -T.half + 10, T.half - 10); }
    }
  }
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (mouse.down && Math.hypot(mouse.x - mouse.sx, mouse.y - mouse.sy) > 6) mouse.box = true;
}
function onUp(e) {
  if (e.button === 1) { mouse.mid = false; return; }
  if (e.button === 2) { const r = mouse.r; mouse.r = null; if (r && !r.drag && !G.over) rightClick(e); return; }
  if (e.button !== 0 || !mouse.down) return;
  mouse.down = false;
  if (G.over) return;
  const add = e.shiftKey;
  if (mouse.box) {
    const x0 = Math.min(mouse.sx, mouse.x), x1 = Math.max(mouse.sx, mouse.x), y0 = Math.min(mouse.sy, mouse.y), y1 = Math.max(mouse.sy, mouse.y);
    if (!add) clearSel();
    const v = V();
    for (const u of G.units) if (u.owner === G.me && !u.dead && !u.downed) {
      const p = toScreen(u.x, entityY(u), u.z, v);
      if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) select(u);
    }
    mouse.box = false;
    if (G.selection.size) uiSound('click');
    return;
  }
  const hit = pick(mouse.x, mouse.y);
  const now = performance.now(), dbl = now - lastClick < 320; lastClick = now;
  if (hit && hit.isUnit && hit.owner === G.me) {
    if (dbl) {
      const v = V();
      for (const u of G.units) if (u.owner === G.me && !u.dead && u.kind === hit.kind) {
        const p = toScreen(u.x, entityY(u), u.z, v);
        if (p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight) select(u);
      }
    } else {
      if (!add) clearSel();
      if (add && G.selection.has(hit)) unselect(hit); else select(hit);
    }
    uiSound('click');
  } else if (hit) {
    clearSel(); select(hit);
  } else if (!add) clearSel();
}

function rightClick(e) {
  if (placing) { cancelPlace(); return; }
  const sel = [...G.selection];
  if (!sel.length) return;
  const mine = sel.filter(s => s.owner === G.me);
  const units = mine.filter(s => s.isUnit);
  const hit = pick(e.clientX, e.clientY);
  const g = groundAt(e.clientX, e.clientY);
  if (!units.length) {
    const b = mine.find(s => s.isBuilding);
    if (b && g) { b.rally = [g.x, g.z]; uiSound('click'); }
    return;
  }
  // missions spéciales selon la cible
  if (hit && hit.isUnit && hit.owner === G.me && hit.cargo && hit !== units[0]) {
    const inf = units.filter(u => u.inf);
    if (inf.length) { inf.forEach(u => u.mission('board', hit)); flash(hit.x, hit.z, 0x60c0ff); uiSound('click'); return; }
  }
  if (hit && hit.isBuilding && hit.owner >= 0) {
    const eng = units.filter(u => u.stats.engineer), spies = units.filter(u => u.stats.spy), sf = units.filter(u => u.stats.c4);
    if (allied(hit.owner, G.me)) {
      if (eng.length && hit.hp < hit.maxHp) { eng.forEach(u => u.mission('repair', hit)); flash(hit.x, hit.z, 0x60c0ff); uiSound('click'); return; }
    } else {
      let used = false;
      if (eng.length && hit.type !== 'hq') { eng.forEach(u => u.mission('capture', hit)); used = true; }
      if (spies.length) { spies.forEach(u => u.mission('infiltrate', hit)); used = true; }
      if (sf.length) { sf.forEach(u => u.mission('c4', hit)); used = true; }
      if (used) {
        for (const u of units) if (!u.stats.engineer && !u.stats.spy && !u.stats.c4) u.attack(hit);
        flash(hit.x, hit.z, 0xffa040); uiSound('click'); return;
      }
    }
  }
  if (hit && !allied(hit.owner, G.me) && (hit.owner >= 0 || hit.type === 'house')) {
    for (const u of units) u.attack(hit);
    flash(hit.x, hit.z, 0xff4040);
  } else if (g) {
    // formation autour du point
    const n = units.length, cols = Math.ceil(Math.sqrt(n)), sp = units.some(u => u.vehicle) ? 4.5 : 2.4;
    const cx = units.reduce((a, u) => a + u.x, 0) / n, cz = units.reduce((a, u) => a + u.z, 0) / n;
    const ang = Math.atan2(g.x - cx, g.z - cz);
    const sorted = units.slice().sort((a, b) => (a.vehicle ? 0 : 1) - (b.vehicle ? 0 : 1));
    sorted.forEach((u, i) => {
      const r = Math.floor(i / cols) - (Math.ceil(n / cols) - 1) / 2, c = (i % cols) - (cols - 1) / 2;
      const ox = c * sp, oz = -r * sp;
      const x = g.x + ox * Math.cos(ang) + oz * Math.sin(ang), z = g.z - ox * Math.sin(ang) + oz * Math.cos(ang);
      if (e.ctrlKey || e.altKey) u.amoveTo(x, z); else u.moveTo(x, z);
    });
    flash(g.x, g.z, e.ctrlKey || e.altKey ? 0xff8040 : 0x60ff60);
  }
  uiSound('click');
}

let flashes = [];
function flash(x, z, color) {
  const m = new G.THREE.Mesh(new G.THREE.RingGeometry(0.6, 1.2, 20), new G.THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, G.terrain.groundY(x, z) + 0.2, z); G.scene.add(m);
  flashes.push({ m, t: 0.5 });
}

function select(e) { G.selection.add(e); e.ring.visible = true; e.ring.material = e.owner === G.me ? ringMat(0x5dff6a) : ringMat(0xff5040); }
function unselect(e) { G.selection.delete(e); e.ring.visible = false; }
function clearSel() { for (const e of G.selection) e.ring.visible = false; G.selection.clear(); }
const ringMats = {};
function ringMat(c) { return ringMats[c] ||= new G.THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, depthWrite: false }); }

function onKey(e) {
  if (e.code === 'Escape') { if (pauseOpen()) togglePause(false); else if (targeting) targeting = null; else if (!$('tech').hidden) toggleTech(false); else if (placing) cancelPlace(); else if (G.selection.size) clearSel(); else togglePause(true); return; }
  if (e.code === 'F10') { e.preventDefault(); togglePause(); return; }
  if (G.paused) return;
  if (G.over || !G.terrain) return;
  keys.add(e.code);
  const d = e.code.match(/^Digit([1-9])$/);
  if (d) {
    const n = d[1];
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); groups[n] = [...G.selection].filter(s => s.isUnit && s.owner === G.me); log(`Groupe ${n} : ${groups[n].length} unités`); }
    else if (groups[n]) {
      clearSel(); groups[n] = groups[n].filter(u => !u.dead); groups[n].forEach(select);
      const now = performance.now();
      if (groups[n].length && now - (groups[n].t || 0) < 350) centerOn(groups[n][0].x, groups[n][0].z);
      groups[n].t = now;
    }
  }
  if (e.code === 'KeyN') rotTarget = Math.round(G.camAngle / (Math.PI * 2)) * Math.PI * 2;
  if (e.code === 'KeyX') action('stop');
  if (e.code === 'KeyU') action('unload');
  const fk = /^F([1-8])$/.exec(e.code); if (fk) { const b = $('powers').children[fk[1] - 1]; if (b) { e.preventDefault(); b.click(); } }
  if (e.code === 'KeyP') action('patrol');
  if (e.code === 'KeyG') action('hold');
  if (e.code === 'KeyA' && e.shiftKey) action('amove');
  if (e.code === 'KeyR') { if (placing) rotatePlace(1); else action('repair'); }
  if (e.code === 'Delete') action('sell');
  if (e.code === 'KeyT') toggleTech();
  if (e.code === 'KeyH') { const hq = G.buildings.find(b => b.owner === G.me && b.type === 'hq') || G.buildings.find(b => b.owner === G.me); if (hq) centerOn(hq.x, hq.z); }
  if (e.code === 'Space') { e.preventDefault(); const s = [...G.selection][0]; if (s) centerOn(s.x, s.z); }

}

// ---------- Construction ----------
function startPlace(type) {
  const P = G.players[G.me], st = BUILDINGS[type];
  if (P.money < st.cost) { log('Fonds insuffisants'); uiSound('error'); return; }
  const req = buildReq(G.me, type);
  if (req) { log(`Nécessite : ${req}`); uiSound('error'); return; }
  targeting = null;
  cancelPlace();
  placing = type; placeRot = 0;
  ghost = new G.THREE.Mesh(new G.THREE.BoxGeometry(st.w, st.h, st.d), new G.THREE.MeshBasicMaterial({ color: 0x50ff50, transparent: true, opacity: 0.35, depthWrite: false }));
  const face = new G.THREE.Mesh(new G.THREE.BoxGeometry(Math.min(4, st.w * 0.4), 0.4, 2.4), new G.THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
  face.position.set(0, -st.h / 2 + 0.3, st.d / 2 + 1.2); ghost.add(face);   // repère de la façade (sortie des unités)
  G.scene.add(ghost);
  if (!st.shore && !st.onOil) log('Molette ou R : tourner le bâtiment avant de valider');
  if (st.onOil) log('Pose le derrick sur une tache de pétrole');
  if (st.shore) log('Pose le chantier naval au bord d\'une eau profonde');
}
function rotatePlace(dir) { const st = BUILDINGS[placing]; if (!st || st.shore || st.onOil) return; placeRot = (placeRot + (dir > 0 ? 1 : 3)) & 3; if (ghost) ghost.rotation.y = placeRot * Math.PI / 2; uiSound('click'); }
function cancelPlace() { placing = null; if (ghost) { G.scene.remove(ghost); ghost = null; } refreshSidebar(); }
function ghostPos() {
  const g = groundAt(mouse.x, mouse.y); if (!g) return null;
  let x = Math.round(g.x / 2) * 2, z = Math.round(g.z / 2) * 2;
  if (BUILDINGS[placing].onOil) { const o = G.oil.filter(o => !o.taken).sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z))[0]; if (o && Math.hypot(o.x - g.x, o.z - g.z) < 8) { x = o.x; z = o.z; } }
  return [x, z];
}
function tryPlace() {
  const p = ghostPos(); if (!p) return;
  const b = placeBuilding(G.me, placing, p[0], p[1], placeRot);
  if (b) { uiSound('click'); cancelPlace(); }
  else { const st = BUILDINGS[placing]; log(st.onOil ? 'Il faut une tache de pétrole libre près de ta base' : st.shore ? 'Il faut une rive d\'eau profonde près de ta base' : 'Emplacement impossible : trop loin de ta base ou occupé'); uiSound('error'); }
}

// ---------- Barre latérale : onglets de construction et de production ----------
const sideBtns = [];
// un seul onglet actif pour la construction et la production : la grille affiche son contenu
let activeTab = 'base';
function mkTabs(id, tabs) {
  const el = $(id); el.innerHTML = '';
  for (const [k, label] of Object.entries(tabs)) {
    const b = document.createElement('button'); b.textContent = label; b.dataset.k = k; b.setAttribute('role', 'tab');
    b.onclick = () => { activeTab = k; syncTabs(); refreshSidebar(); };
    el.appendChild(b);
  }
}
function setMode(m) {
  $('side').className = m; $('mt-b').classList.toggle('on', m === 'mb'); $('mt-u').classList.toggle('on', m === 'mu');
  const row = $(m === 'mb' ? 'build-tabs' : 'prod-tabs');
  if (![...row.children].some(b => b.dataset.k === activeTab)) { activeTab = row.firstElementChild.dataset.k; }
  syncTabs(); refreshSidebar();
}
function syncTabs() { for (const b of document.querySelectorAll('#build-tabs button, #prod-tabs button')) { b.classList.toggle('on', b.dataset.k === activeTab); b.setAttribute('aria-selected', b.dataset.k === activeTab); }  const on = document.querySelector('#side .tabs button.on'); $('sect-t').textContent = on ? on.textContent : ''; }
function buildSidebar() {
  const P = G.players[G.me];
  mkTabs('build-tabs', BUILD_CATS);
  mkTabs('prod-tabs', CATS);
  $('mt-b').onclick = () => setMode('mb'); $('mt-u').onclick = () => setMode('mu');
  $('bacts').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) action(b.dataset.act); });
  setMode([...$('build-tabs').children].some(b => b.dataset.k === activeTab) ? 'mb' : 'mu');
  const mk = (parent, key, label, cost, tab, onL, onR, tip) => {
    const b = document.createElement('button'); b.className = 'it';
    b.innerHTML = `<svg viewBox="0 0 34 22">${iconOf(key)}</svg><span class="lb"></span><span class="cost">$${cost}</span><span class="q" hidden></span><span class="pg"></span>`;
    b.querySelector('.lb').textContent = label;
    b.onclick = onL; b.oncontextmenu = e => { e.preventDefault(); onR?.(); };
    $('items').appendChild(b); sideBtns.push({ b, key, tab, tip }); return b;
  };
  for (const [t, st] of Object.entries(BUILDINGS)) if (t !== 'hq') mk('build', t, st.name, st.cost, st.cat, () => startPlace(t), cancelPlace, st.desc);
  for (const [k, u] of Object.entries(UNITS)) {
    const st = unitStats(k, P.faction, P);
    mk('prod', k, st.name, st.cost, u.cat, () => queue(k), () => unqueue(k), u.desc);
  }
}
function producers(kind) {
  const from = UNITS[kind].from;
  return G.buildings.filter(b => b.owner === G.me && b.type === from && b.progress >= 1 && !b.dead);
}
let capNow = null;
function capFull(kind) {
  const g = CAP_OF[UNITS[kind].from]; if (!g) return '';
  const c = (capNow = capInfo(G.me))[g];
  return c.n >= c.max ? `${c.n}/${c.max} ${CAP_NAMES[g]}` : '';
}
function queue(kind) {
  const req = unitReq(G.me, kind);
  if (req) { log(`Nécessite : ${req}`); uiSound('error'); return; }
  const full = capFull(kind);
  if (full) { log(`Capacité atteinte (${full}). Construis : ${CAP_BLD[CAP_OF[UNITS[kind].from]]}`); uiSound('error'); return; }
  const ps = producers(kind);
  ps.sort((a, b) => a.queue.length - b.queue.length);
  if (!ps[0].queueUnit(kind)) { log('Fonds insuffisants'); uiSound('error'); } else uiSound('click');
}
function unqueue(kind) {
  for (const b of producers(kind)) {
    const i = b.queue.lastIndexOf(kind);
    if (i >= 0) { b.queue.splice(i, 1); if (i === 0) b.prod = 0; const P = G.players[G.me]; P.money += unitStats(kind, P.faction, P).cost; return; }
  }
}
export function refreshSidebar() {
  const P = G.players[G.me];
  const alive = G.buildings.some(x => x.owner === G.me && !x.dead);
  for (const { b, key, tab, tip } of sideBtns) {
    if (BUILDINGS[key]) {
      b.hidden = tab !== activeTab;
      if (b.hidden) continue;
      const st = BUILDINGS[key], req = buildReq(G.me, key);
      b.disabled = P.money < st.cost || !!req || !alive;
      b.title = (req ? `Nécessite : ${req}. ` : '') + (tip || '') + (st.power ? ` (énergie ${st.power > 0 ? '+' : ''}${st.power})` : '');
      b.classList.toggle('arm', placing === key);
    } else {
      b.hidden = tab !== activeTab;
      if (b.hidden) continue;
      const req = unitReq(G.me, key), ps = req ? [] : producers(key), st = unitStats(key, P.faction, P);
      const cg = CAP_OF[UNITS[key].from], cc = cg && capNow?.[cg], full = !!cc && cc.n >= cc.max;
      b.disabled = !!req || ((P.money < st.cost || full) && !ps.some(p => p.queue.includes(key)));
      b.classList.toggle('capfull', full);
      b.title = (req ? `Nécessite : ${req}. ` : '') + (full ? `Capacité atteinte (${cc.n}/${cc.max}) : construis ${CAP_BLD[cg]}. ` : '') + (tip || '');
      b.querySelector('.cost').textContent = '$' + st.cost;
      const n = ps.reduce((a, p) => a + p.queue.filter(k => k === key).length, 0);
      const q = b.querySelector('.q'); q.hidden = !n; q.textContent = n;
      const cur = ps.find(p => p.queue[0] === key);
      b.querySelector('.pg').style.width = cur ? (cur.prod / st.time * 100) + '%' : '0';
    }
  }
}

function refreshInfo() {
  const sel = [...G.selection].filter(s => !s.dead);
  const el = $('info');
  for (const b of $('bacts').children) b.disabled = !sel.some(x => x.isBuilding && x.owner === G.me && (b.dataset.act !== 'sell' || x.type !== 'hq'));
  if (!sel.length) { lastInfo = ''; el.innerHTML = '<div class="empty">Rien de sélectionné. Clique sur une unité ou trace un cadre.</div>'; return; }
  const acts = [];
  let html = '';
  const transports = sel.filter(s => s.isUnit && s.owner === G.me && s.cargo?.length);
  if (transports.length) acts.push(['unload', `Décharger (U) · ${transports.reduce((a, t) => a + t.cargo.length, 0)}`]);
  if (sel.length === 1) {
    const e = sel[0];
    const owner = e.owner >= 0 ? FACTIONS[G.players[e.owner].faction].name + (e.owner === G.me ? '' : allied(e.owner, G.me) ? ' (allié)' : ' (ennemi)') : 'Civil';
    let extra = '';
    if (e.isBuilding && e.progress < 1) extra = `Construction ${Math.round(e.progress * 100)} %`;
    else if (e.isBuilding && e.queue?.length) extra = `Production : ${e.queue.length} en file`;
    else if (e.isBuilding && e.stats.super) extra = `Charge ${Math.round(e.charge * 100)} %`;
    else if (e.isBuilding && e.stats.income) extra = `Revenu +${e.stats.income}/s`;
    else if (e.isBuilding && e.stats.desc) extra = e.stats.desc;
    else if (e.isUnit) {
      extra = e.stats.weapon !== 'none' ? `Portée ${Math.round(e.stats.range)} · Dégâts ${Math.round(e.stats.dmg)}` : e.stats.desc;
      if (e.cargo) extra += `<br>À bord : ${e.cargo.length} / ${e.stats.transport}`;
      if (e.fuel !== null && e.fuel !== undefined) extra += `<br>Carburant ${Math.round(e.fuel * 100)} %${e.fuel <= 0 ? ' (à sec)' : e.grounded ? ' (au sol, plein en cours)' : ''}`;
      if (e.plane) extra += `<br>Munitions : ${e.ammo} / ${e.stats.ammo}${e.landed ? ' (réarmement)' : ''}`;
      if (e.downed) extra = 'Blessé, attend les secours';
      if (e.stats.stealth) extra += '<br>Furtif';
    }
    if (e.isBuilding && e.owner === G.me && Object.values(UNITS).some(u => u.from === e.type)) extra += '<br>Clic droit au sol : point de ralliement';
    html = `<div class="n">${e.name}</div><div class="sm">${owner}</div><div class="bar"><i style="width:${hpFrac(e) * 100}%;background:${barColor(hpFrac(e))}"></i></div><div class="sm">${Math.max(0, Math.round(e.hp))} / ${Math.round(e.maxHp)} PV</div><div class="sm">${extra || ''}</div>`;
  } else {
    const counts = {};
    for (const s of sel) if (s.isUnit) counts[s.stats.name] = (counts[s.stats.name] || 0) + 1;
    html = `<div class="n">${sel.length} unités</div>` + Object.entries(counts).map(([k, v]) => `<div class="sm">${v} × ${k}</div>`).join('');
  }
  const myU = sel.filter(x => x.isUnit && x.owner === G.me), myB = sel.filter(x => x.isBuilding && x.owner === G.me);
  if (myU.length) {
    acts.unshift(['stop', 'Arrêter', 'X'], ['amove', 'Attaquer', '⇧A', armed === 'amove'], ['patrol', 'Patrouille', 'P', armed === 'patrol'], ['hold', 'Tenir', 'G', myU.every(u => u.hold)]);
    if (myU.some(u => u.patrol)) html += '<div class="sm">En patrouille</div>';
  }
  if (myB.length && !myB.some(b => b.type === 'hq')) acts.push(['repair', myB.some(b => b.repairing) ? 'Réparation…' : 'Réparer', 'R', myB.some(b => b.repairing)], ['sell', 'Vendre', 'Suppr']);
  else if (myB.length) acts.push(['repair', myB.some(b => b.repairing) ? 'Réparation…' : 'Réparer', 'R', myB.some(b => b.repairing)]);
  let cells = '';
  if (myU.length > 1) {
    const by = {}; for (const u of myU) (by[u.kind] ||= []).push(u);
    cells = '<div class="cells">' + Object.entries(by).slice(0, 8).map(([k, l]) => `<button class="cell" data-kind="${k}" title="${l[0].stats.name} : ne garder que ce type"><svg viewBox="0 0 34 22">${iconOf(k)}</svg><b>x${l.length}</b></button>`).join('') + '</div>';
  }
  const head = sel.length === 1 ? sel[0].name : `Groupe de combat — ${sel.length} unités`;
  html = `<div class="i-head"><svg viewBox="0 0 40 40">${$('emb-g').innerHTML}</svg>${head}</div><div class="i-main"><div class="i-id">${html}</div>${cells}</div>`;
  if (acts.length) html += '<div class="acts">' + acts.map(([k, label, key, on]) => `<button data-act="${k}"${on ? ' class="on"' : ''}>${key ? `<kbd>${key}</kbd>` : ''}${label}</button>`).join('') + '</div>';
  if (0) html += '<div class="acts">' + acts.map(([k, label]) => `<button data-act="${k}">${label}</button>`).join('') + '</div>';
  if (html !== lastInfo) { el.innerHTML = html; lastInfo = html; }
}
let lastInfo = '', armed = null;
function action(k) {
  const us = [...G.selection].filter(u => u.isUnit && u.owner === G.me && !u.dead), bs = [...G.selection].filter(b => b.isBuilding && b.owner === G.me && !b.dead);
  if (k === 'stop') { us.forEach(u => { u.stop(); u.hold = false; }); armed = null; uiSound('click'); }
  if (k === 'hold') { const on = !us.every(u => u.hold); us.forEach(u => { u.stop(); u.hold = on; }); uiSound('click'); }
  if (k === 'amove' || k === 'patrol') { armed = armed === k ? null : k; if (armed) log(k === 'patrol' ? 'Patrouille : clique le point d\'arrivée (clic droit pour annuler)' : 'Attaque en mouvement : clique la destination (clic droit pour annuler)'); }
  if (k === 'repair') { bs.forEach(b => (b.repairing = !b.repairing && b.hp < b.maxHp)); uiSound('click'); }
  if (k === 'sell') { let t = 0; bs.forEach(b => { G.selection.delete(b); t += b.sell(); }); if (t) { log(`Bâtiment vendu : +$${t}`); uiSound('done'); } }
  if (k === 'tech') toggleTech();
  infoT = 0;
  if (k === 'unload') {
    let n = 0;
    for (const s of G.selection) if (s.isUnit && s.owner === G.me && s.cargo) n += s.unload();
    if (!n && [...G.selection].some(s => s.cargo?.length)) log('Impossible de débarquer ici : approche-toi de la terre ferme');
    uiSound('click'); infoT = 0;
  }
}

// ---------- Roue technologique ----------
// Vraie roue : 6 secteurs (branches) × 4 anneaux (niveaux), du centre vers l'extérieur.
function buildTech() {
  const wheel = $('wheel');
  const branches = Object.entries(TECH), n = branches.length, R0 = 92, W = 68;
  const pt = (r, a) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
  const wrap = (t, max = 15) => { const out = []; let line = ''; for (const w of t.split(' ')) { if ((line + ' ' + w).trim().length > max && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); } out.push(line); return out; };
  let svg = `<svg viewBox="-470 -440 940 880" role="group" aria-label="Roue technologique"><circle r="${R0 - 4}" class="hubc"/><text class="hubn" y="8" id="cp-hub">0</text><text class="hubs" y="30">PC</text>`;
  branches.forEach(([bk, br], bi) => {
    const a0 = -Math.PI / 2 - Math.PI / n + bi * (Math.PI * 2 / n) + 0.012, a1 = a0 + Math.PI * 2 / n - 0.024, am = (a0 + a1) / 2;
    br.nodes.forEach((nd, ti) => {
      const r0 = R0 + ti * W + 2, r1 = R0 + (ti + 1) * W - 2;
      const d = `M${pt(r0, a0)} L${pt(r1, a0)} A${r1} ${r1} 0 0 1 ${pt(r1, a1)} L${pt(r0, a1)} A${r0} ${r0} 0 0 0 ${pt(r0, a0)}Z`;
      const rm = (r0 + r1) / 2, cx = Math.cos(am) * rm, cy = Math.sin(am) * rm;
      const lines = wrap(nd.name, ti === 0 ? 12 : 15);
      const kind = nd.kind === 'power' ? 'pouvoir' : nd.kind === 'unlock' ? 'superarme' : 'passif';
      svg += `<g class="tn" data-id="${nd.id}" tabindex="0"><title>${nd.name} : ${nd.desc} (${NODES[nd.id].cost} PC)</title><path d="${d}"/>`;
      lines.forEach((l, k) => { svg += `<text x="${cx.toFixed(1)}" y="${(cy + (k - lines.length / 2) * 13 + 4).toFixed(1)}">${l}</text>`; });
      svg += `<text class="c" x="${cx.toFixed(1)}" y="${(cy + lines.length / 2 * 13 + 8).toFixed(1)}">${NODES[nd.id].cost} PC · ${kind}</text></g>`;
    });
    const lr = R0 + 4 * W + 26;
    svg += `<text class="brl" x="${(Math.cos(am) * lr).toFixed(1)}" y="${(Math.sin(am) * lr + 5).toFixed(1)}">${br.name}</text>`;
  });
  wheel.innerHTML = svg + '</svg>';
  for (const g of wheel.querySelectorAll('.tn')) {
    const buy = () => { if (buyTech(G.me, g.dataset.id)) { uiSound('done'); refreshTech(); buildPowers(); } else uiSound('error'); };
    g.addEventListener('click', buy); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); buy(); } });
  }
}
function refreshTech() {
  const P = G.players[G.me];
  $('cp-n').textContent = P.cp; $('cp-hub').textContent = P.cp;
  for (const b of $('wheel').querySelectorAll('.tn')) b.setAttribute('class', 'tn ' + techState(P, b.dataset.id));
}
function toggleTech(show = $('tech').hidden) {
  $('tech').hidden = !show;
  if (show) refreshTech();
}

// ---------- Barre des pouvoirs ----------
let targeting = null, powerSig = '', targetRing;
function buildPowers() {
  const list = powersOf(G.me), sig = list.map(p => p.id).join();
  if (sig === powerSig) return;
  powerSig = sig;
  const bar = $('powers'); bar.innerHTML = '';
  bar.hidden = !list.length;
  for (const p of list) {
    const b = document.createElement('button'); b.className = 'pw' + (p.sup ? ' sup' : ''); b.dataset.id = p.id;
    const n = bar.children.length + 1;
    b.innerHTML = `<span class="ic"><kbd>F${n}</kbd><svg viewBox="0 0 24 24" fill="currentColor"><path d="${p.sup ? 'M12 2l3 7h7l-5.500 4.500 2 7.500-6.500-4.500L5.500 21l2-7.500L2 9h7z' : p.target === 'self' ? 'M12 2 4 6v6c0 5 3.500 8.500 8 10 4.500-1.500 8-5 8-10V6z' : 'M21 3 3 10l7 3 3 7z'}"/></svg></span><span class="tx"><span class="nm"></span><small></small></span><span class="cdw"><i></i></span>`;
    b.querySelector('.nm').textContent = p.name; b.title = p.desc || '';
    b.onclick = () => {
      const q = powersOf(G.me).find(x => x.id === p.id);
      if (!q?.ready) { uiSound('error'); return; }
      if (q.target === 'self') { usePower(G.me, q.id, 0, 0); uiSound('done'); return; }
      targeting = q; cancelPlace(); log(`${q.name} : clique sur la carte pour choisir la cible (clic droit pour annuler)`);
    };
    bar.appendChild(b);
  }
}
function refreshPowers() {
  buildPowers();
  const list = powersOf(G.me);
  for (const b of $('powers').children) {
    const p = list.find(x => x.id === b.dataset.id); if (!p) continue;
    b.classList.toggle('ready', p.ready); b.classList.toggle('arm', targeting?.id === p.id);
    b.querySelector('.cdw i').style.width = (Math.min(1, p.frac) * 100) + '%';
    const lf = Math.max(0, Math.ceil(p.left || 0)); b.querySelector('small').textContent = p.ready ? '(prêt)' : `(${Math.floor(lf / 60)}:${String(lf % 60).padStart(2, '0')})`;
  }
}

const barColor = f => (f > 0.6 ? '#5fc25a' : f > 0.3 ? '#e0b43c' : '#e0503c');

// ---------- Minicarte ----------
function drawMiniBg() {
  const T = G.terrain, n = 256;
  miniBg = document.createElement('canvas'); miniBg.width = miniBg.height = n;
  const c = miniBg.getContext('2d'), img = c.createImageData(n, n);
  const col = T.geo.attributes.color.array;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -T.half + (i + 0.5) / n * T.size, z = -T.half + (j + 0.5) / n * T.size;
    const vi = Math.round((x + T.half) / T.step), vj = Math.round((z + T.half) / T.step);
    const k = vj * T.vpr + vi, h = T.H[k], o = (j * n + i) * 4;
    if (h < T.waterLevel) { img.data.set([50, 90, 110, 255], o); continue; }
    const sh = 0.85 + h * 0.015;
    img.data.set([col[k * 3] * 255 * sh, col[k * 3 + 1] * 255 * sh, col[k * 3 + 2] * 255 * sh, 255], o);
  }
  c.putImageData(img, 0, 0);
  for (const t of T.trees.list) { c.fillStyle = 'rgba(20,50,20,.6)'; c.fillRect((t.x + T.half) / T.size * n - 1, (t.z + T.half) / T.size * n - 1, 2, 2); }
}
// La minicarte tourne avec la caméra : la direction de vue pointe toujours vers le haut.
function drawMini() {
  const T = G.terrain, W = mini.width, s = W / T.size;
  const mx = x => (x + T.half) * s;
  mctx.setTransform(1, 0, 0, 1, 0, 0);
  mctx.fillStyle = '#0c0d0c'; mctx.fillRect(0, 0, W, W);
  mctx.save();
  mctx.beginPath(); mctx.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2); mctx.clip();
  // carte entière inscrite dans le cercle quel que soit l'angle
  const k = Math.SQRT1_2;
  mctx.translate(W / 2, W / 2); mctx.rotate(G.camAngle); mctx.scale(k, k); mctx.translate(-W / 2, -W / 2);
  miniXf = mctx.getTransform();
  mctx.drawImage(miniBg, 0, 0, W, W);
  mctx.fillStyle = '#000';
  for (const o of G.oil) { mctx.fillRect(mx(o.x) - 2, mx(o.z) - 2, 4, 4); }
  for (const b of G.props) if (!b.dead && isExplored(b.x, b.z)) { mctx.fillStyle = '#8f8676'; mctx.fillRect(mx(b.x) - 2, mx(b.z) - 2, 4, 4); }
  if (G.opts.fow && FOW.n) {
    // assombrir ce qui n'est pas visible
    const n = FOW.n, img = fowImg || (fowImg = mctx.createImageData(n, n));
    for (let k = 0; k < n * n; k++) { const v = FOW.data[k]; img.data[k * 4 + 3] = 255 - Math.min(255, v * 2.2 + (v ? 40 : 0)); }
    fowCv.width = fowCv.height = n; fowCv.getContext('2d').putImageData(img, 0, 0);
    mctx.drawImage(fowCv, 0, 0, W, W);
  }
  for (const b of G.buildings) if (!b.dead && !b.hidden) {
    mctx.fillStyle = G.players[b.owner].css;
    mctx.fillRect(mx(b.x) - b.w * s / 2, mx(b.z) - b.d * s / 2, Math.max(4, b.w * s), Math.max(4, b.d * s));
  }
  for (const u of G.units) if (!u.dead && !u.hidden) {
    mctx.fillStyle = G.selection.has(u) ? '#fff' : G.players[u.owner].css;
    mctx.fillRect(mx(u.x) - 1.5, mx(u.z) - 1.5, u.vehicle ? 4 : 3, u.vehicle ? 4 : 3);
  }
  // champ de vision
  const pts = [[0, 0], [innerWidth - $('side').offsetWidth, 0], [innerWidth - $('side').offsetWidth, innerHeight], [0, innerHeight]].map(([x, y]) => groundAt(x, y) || null);
  if (pts.every(Boolean)) {
    mctx.strokeStyle = 'rgba(255,255,255,.85)'; mctx.lineWidth = 1; mctx.beginPath();
    pts.forEach((p, i) => (i ? mctx.lineTo(mx(p.x), mx(p.z)) : mctx.moveTo(mx(p.x), mx(p.z))));
    mctx.closePath(); mctx.stroke();
  }
  mctx.restore();
  // repère nord
  const na = G.camAngle; mctx.fillStyle = '#c9b98a'; mctx.font = '600 12px Barlow, sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
  mctx.fillText('N', W / 2 - Math.sin(na) * (W / 2 - 10), W / 2 - Math.cos(na) * (W / 2 - 10));
}
let miniXf = null;
let fowImg = null; const fowCv = document.createElement('canvas');
function miniClick(e) {
  const r = mini.getBoundingClientRect(), T = G.terrain;
  if (!miniXf) return;
  const px = (e.clientX - r.left) / r.width * mini.width, py = (e.clientY - r.top) / r.height * mini.height;
  const p = new DOMPoint(px, py).matrixTransform(miniXf.inverse());
  const x = p.x / mini.width * T.size - T.half, z = p.y / mini.height * T.size - T.half;
  if (e.button === 2) {
    const units = [...G.selection].filter(s => s.isUnit && s.owner === G.me);
    units.forEach(u => u.moveTo(x + rand(-4, 4), z + rand(-4, 4)));
    return;
  }
  centerOn(x, z);
}

// ---------- Mise à jour par image ----------
// ---------- Survol : contour rouge sur les ennemis sous la souris ----------
let hoverE = null, hoverObj = [], hoverMat, hoverLine, hoverT = 0;
function clearHover() {
  for (const h of hoverObj) { h.parent?.remove(h); if (h.isLineSegments) h.geometry.dispose(); }
  hoverObj = []; hoverE = null;
}
function setHover(e) {
  if (e === hoverE) return;
  clearHover(); if (!e) return;
  const THREE = G.THREE;
  hoverMat ||= new THREE.MeshBasicMaterial({ color: 0xff3a28, side: THREE.BackSide });
  hoverLine ||= new THREE.LineBasicMaterial({ color: 0xff4a30 });
  hoverE = e;
  if (e.isUnit) {
    const list = []; e.mesh.traverse(o => { if (o.isMesh && o !== e.ring && o.visible && !o.userData.hov) list.push(o); });
    for (const o of list) { const h = new THREE.Mesh(o.geometry, hoverMat); h.userData.hov = true; h.scale.setScalar(e.inf ? 1.25 : 1.1); o.add(h); hoverObj.push(h); }
  } else {
    const H = e.stats.h + 0.6, box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(e.w + 0.8, H, e.d + 0.8)), hoverLine);
    box.position.y = H / 2; e.parts.group.add(box); hoverObj.push(box);
  }
}
function updateHover(dt) {
  if (hoverE && (hoverE.dead || hoverE.hidden)) clearHover();
  hoverT -= dt; if (hoverT > 0) return; hoverT = 0.06;
  let e = null;
  if (mouse.in && !mouse.down && !placing) { const h = pick(mouse.x, mouse.y); if (h && h.owner >= 0 && hostile(h.owner, G.me) && !h.hidden) e = h; }
  setHover(e);
  $('game').style.cursor = targeting ? 'crosshair' : e && [...G.selection].some(s => s.isUnit && s.owner === G.me) ? 'crosshair' : '';
}

let miniT = 0, infoT = 0, lastAng = 0;
export function updateUI(dt) {
  const P = G.players[G.me];
  $('t-money').textContent = '$' + Math.floor(P.money);
  $('t-inc').textContent = `+${Math.round(P.income)}/s`;
  const pw = $('t-pow'); pw.querySelector('b').textContent = `${P.powUse} / ${P.powGen} MW`; pw.classList.toggle('low', P.lowPower);
  capNow = capInfo(G.me);
  for (const g of ['inf', 'veh', 'air']) { const e = $('t-cap-' + g); e.textContent = `${capNow[g].n}/${capNow[g].max}`; e.parentElement.classList.toggle('low', capNow[g].n >= capNow[g].max); }
  const eg = $('egauge'); eg.classList.toggle('low', P.lowPower); eg.firstElementChild.style.height = Math.round(Math.min(1, P.powGen ? (P.powGen - P.powUse) / P.powGen * 0.5 + 0.5 : 0) * 100) + '%';
  pw.title = `Production ${P.powGen}, consommation ${P.powUse}` + (P.lowPower ? '. Sous-alimentation : production et défenses ralenties' : '');
  $('t-cp').textContent = P.cp;
  if (targeting) {
    const g = groundAt(mouse.x, mouse.y);
    targetRing.visible = !!g;
    if (g) { const r = targeting.r || 12; targetRing.scale.setScalar(r); targetRing.position.set(g.x, G.terrain.groundY(g.x, g.z) + 0.4, g.z); }
  } else targetRing.visible = false;
  // fantôme de construction
  if (placing && ghost) {
    const p = ghostPos();
    if (p) {
      const st = BUILDINGS[placing];
      ghost.position.set(p[0], G.terrain.height(p[0], p[1]) + st.h / 2, p[1]);
      ghost.material.color.setHex(canPlace(G.me, placing, p[0], p[1], placeRot) && P.money >= st.cost ? 0x50ff50 : 0xff4040);
    }
  }
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i]; f.t -= dt; f.m.scale.setScalar(1 + (0.5 - f.t) * 3); f.m.material.opacity = f.t * 2;
    if (f.t <= 0) { G.scene.remove(f.m); flashes.splice(i, 1); }
  }
  const selB = [...G.selection].find(s => s.isBuilding && s.owner === G.me && Object.values(UNITS).some(u => u.from === s.type));
  rallyMarker.visible = !!selB;
  if (selB) rallyMarker.position.set(selB.rally[0], G.terrain.groundY(selB.rally[0], selB.rally[1]) + 1.2 + Math.sin(G.time * 4) * 0.2, selB.rally[1]);

  miniT -= dt; if (miniT <= 0 || G.camAngle !== lastAng) { if (miniT <= 0) { miniT = 0.2; refreshSidebar(); refreshPowers(); if (!$('tech').hidden) refreshTech(); } lastAng = G.camAngle; drawMini(); }
  infoT -= dt; if (infoT <= 0) { infoT = 0.25; refreshInfo(); }
  updateHover(dt);
  drawOverlay();
}

function drawOverlay() {
  const c = octx; c.clearRect(0, 0, ov.width, ov.height);
  const v = V();
  const bar = (e, y, w) => {
    const p = toScreen(e.x, y, e.z, v); if (!p.front) return;
    const f = hpFrac(e);
    const rel = relOf(e.owner);
    c.fillStyle = rel === 'enemy' ? 'rgba(150,20,15,.85)' : rel === 'ally' ? 'rgba(20,70,150,.85)' : 'rgba(0,0,0,.6)';
    c.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, 5);
    c.fillStyle = barColor(f); c.fillRect(p.x - w / 2, p.y, w * f, 3);
    if (rel === 'enemy') { c.fillStyle = '#ff3328'; c.beginPath(); c.moveTo(p.x - w / 2 - 7, p.y - 1); c.lineTo(p.x - w / 2 - 2, p.y + 1.5); c.lineTo(p.x - w / 2 - 7, p.y + 4); c.fill(); }
    if (e.fuel !== null && e.fuel !== undefined && (G.selection.has(e) || e.fuel < 0.25) && allied(e.owner, G.me)) {
      c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(p.x - w / 2 - 1, p.y + 4, w + 2, 4);
      c.fillStyle = e.fuel < 0.25 ? '#e08a3c' : '#5aa0d8'; c.fillRect(p.x - w / 2, p.y + 5, w * e.fuel, 2);
    }
    if (e.isBuilding && e.progress < 1) { c.fillStyle = '#d4a23a'; c.fillRect(p.x - w / 2, p.y + 5, w * e.progress, 3); }
  };
  if (hoverE && !hoverE.dead) {   // nom et vie de l'ennemi survolé
    const y = hoverE.isBuilding ? hoverE.y + hoverE.stats.h + 2 : entityY(hoverE) + (hoverE.vehicle || hoverE.air || hoverE.naval ? 2.4 : 1.6);
    const p = toScreen(hoverE.x, y, hoverE.z, v);
    if (p.front) { c.font = '600 14px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ff8a70'; c.strokeStyle = 'rgba(0,0,0,.8)'; c.lineWidth = 3;
      const label = `${hoverE.name} · ${FACTIONS[G.players[hoverE.owner].faction].name}`; c.strokeText(label, p.x, p.y - 8); c.fillText(label, p.x, p.y - 8); }
    if (!G.selection.has(hoverE) && hoverE.hp >= hoverE.maxHp) bar(hoverE, y, hoverE.isBuilding ? 60 : hoverE.vehicle || hoverE.air || hoverE.naval ? 34 : 20);
  }
  for (const u of G.units) if (!u.dead && !u.hidden && !u.inside && (G.selection.has(u) || u.hp < u.maxHp || u.target && !u.target.dead)) {
    if (u.downed) {   // croix rouge au-dessus des blessés
      if (!allied(u.owner, G.me)) continue;
      const p = toScreen(u.x, entityY(u) + 1.2, u.z, v); if (!p.front) continue;
      c.fillStyle = u.rescuer ? '#e0c060' : '#e04030'; c.fillRect(p.x - 5, p.y - 1.5, 10, 3); c.fillRect(p.x - 1.5, p.y - 5, 3, 10);
      continue;
    }
    bar(u, entityY(u) + (u.vehicle ? 2.4 : u.air || u.naval ? 2.6 : 1.6), u.vehicle || u.air || u.naval ? 34 : 20);
  }
  for (const b of G.buildings) if (!b.dead && !b.hidden && (G.selection.has(b) || b.hp < b.maxHp || b.progress < 1)) bar(b, b.y + b.stats.h + 2, 60);
  for (const b of G.props) if (!b.dead && G.selection.has(b)) bar(b, b.y + 8, 50);
  if (mouse.down && mouse.box) {
    c.strokeStyle = '#7dff86'; c.lineWidth = 1; c.fillStyle = 'rgba(125,255,134,.08)';
    const x = Math.min(mouse.sx, mouse.x), y = Math.min(mouse.sy, mouse.y), w = Math.abs(mouse.x - mouse.sx), h = Math.abs(mouse.y - mouse.sy);
    c.fillRect(x, y, w, h); c.strokeRect(x + 0.5, y + 0.5, w, h);
  }
}
