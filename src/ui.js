// Interface : caméra, souris/clavier, sélection, ordres, barre latérale, minicarte, barres de vie.
import { G, clamp, rand } from './state.js';
import { BUILDINGS, FACTIONS, UNITS, unitStats } from './config.js';
import { FOW, isExplored } from './fow.js';
import { canPlace, placeBuilding } from './ai.js';
import { hpFrac } from './entities.js';
import { ui as uiSound, setVolume } from './audio.js';
import { mat } from './models.js';

const $ = id => document.getElementById(id);
let ov, octx, mini, mctx, miniBg;
const keys = new Set();
const mouse = { x: 0, y: 0, down: false, sx: 0, sy: 0, box: false, mid: false, in: false };
let placing = null, ghost = null, lastClick = 0, soundOn = true;
const groups = {};
let rallyMarker;

const ICONS = {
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
};

export function log(msg) {
  const d = document.createElement('div'); d.textContent = msg; $('log').appendChild(d);
  setTimeout(() => d.remove(), 5000);
  while ($('log').children.length > 4) $('log').firstChild.remove();
}

export function initUI() {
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
  cv.addEventListener('wheel', e => { e.preventDefault(); G.camZoom = clamp(G.camZoom * (1 + Math.sign(e.deltaY) * 0.12), 22, 230); }, { passive: false });
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  mini.addEventListener('contextmenu', e => e.preventDefault());
  mini.addEventListener('pointerdown', miniClick);
  mini.addEventListener('pointermove', e => { if (e.buttons & 1) miniClick(e); });
  $('b-help').onclick = () => { const h = $('help'); h.style.display = h.style.display === 'block' ? 'none' : 'block'; };
  $('b-sound').onclick = () => { soundOn = !soundOn; setVolume(soundOn ? 0.5 : 0); $('b-sound').textContent = soundOn ? 'Son' : 'Muet'; };
  $('b-menu').onclick = () => location.reload();
  $('rot-l').onclick = () => rotBy(Math.PI / 4);
  $('rot-r').onclick = () => rotBy(-Math.PI / 4);
  $('rot-n').onclick = () => { rotTarget = Math.round(G.camAngle / (Math.PI * 2)) * Math.PI * 2; };
  buildSidebar();
  drawMiniBg();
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
  const sideW = $('side').offsetWidth;
  if (mouse.in && !mouse.down && !mouse.mid) {
    if (mouse.x < 8) mx -= 1; if (mouse.x > innerWidth - sideW - 4 && mouse.x < innerWidth - sideW + 2) mx += 1;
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
function entityY(e) { return e.isBuilding ? e.y + e.stats.h * 0.5 : e.air ? e.y : G.terrain.groundY(e.x, e.z) + (e.vehicle ? 1.2 : 1); }

function pick(sx, sy) {
  let best = null, bd = 1e9;
  const v = V();
  for (const u of G.units) {
    if (u.dead || u.hidden) continue;
    const p = toScreen(u.x, entityY(u), u.z, v);
    const d = Math.hypot(p.x - sx, p.y - sy), r = u.vehicle || u.air ? 26 : 16;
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
  if (e.button === 1) { mouse.mid = true; mouse.sx = e.clientX; e.preventDefault(); return; }
  if (e.button === 2) { rightClick(e); return; }
  if (e.button !== 0) return;
  if (placing) { tryPlace(); return; }
  mouse.down = true; mouse.sx = e.clientX; mouse.sy = e.clientY; mouse.box = false;
}
function onMove(e) {
  if (mouse.mid) { G.camAngle -= (e.clientX - mouse.x) * 0.008; }
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (mouse.down && Math.hypot(mouse.x - mouse.sx, mouse.y - mouse.sy) > 6) mouse.box = true;
}
function onUp(e) {
  if (e.button === 1) { mouse.mid = false; return; }
  if (e.button !== 0 || !mouse.down) return;
  mouse.down = false;
  if (G.over) return;
  const add = e.shiftKey;
  if (mouse.box) {
    const x0 = Math.min(mouse.sx, mouse.x), x1 = Math.max(mouse.sx, mouse.x), y0 = Math.min(mouse.sy, mouse.y), y1 = Math.max(mouse.sy, mouse.y);
    if (!add) clearSel();
    const v = V();
    for (const u of G.units) if (u.owner === G.me && !u.dead) {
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
  if (hit && hit.owner !== G.me && (hit.owner >= 0 || hit.type === 'house')) {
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
  if (e.code === 'KeyX') for (const s of G.selection) if (s.isUnit && s.owner === G.me) s.stop();
  if (e.code === 'KeyH') { const hq = G.buildings.find(b => b.owner === G.me && b.type === 'hq') || G.buildings.find(b => b.owner === G.me); if (hq) centerOn(hq.x, hq.z); }
  if (e.code === 'Space') { e.preventDefault(); const s = [...G.selection][0]; if (s) centerOn(s.x, s.z); }
  if (e.code === 'Escape') { if (placing) cancelPlace(); else clearSel(); }
}

// ---------- Construction ----------
function startPlace(type) {
  const P = G.players[G.me], st = BUILDINGS[type];
  if (P.money < st.cost) { log('Fonds insuffisants'); uiSound('error'); return; }
  if (st.needs && !G.buildings.some(b => b.owner === G.me && b.type === st.needs && b.progress >= 1 && !b.dead)) { log(`Nécessite : ${BUILDINGS[st.needs].name}`); uiSound('error'); return; }
  cancelPlace();
  placing = type;
  ghost = new G.THREE.Mesh(new G.THREE.BoxGeometry(st.w, st.h, st.d), new G.THREE.MeshBasicMaterial({ color: 0x50ff50, transparent: true, opacity: 0.35, depthWrite: false }));
  G.scene.add(ghost);
  if (st.onOil) log('Pose le derrick sur une tache de pétrole');
}
function cancelPlace() { placing = null; if (ghost) { G.scene.remove(ghost); ghost = null; } refreshSidebar(); }
function ghostPos() {
  const g = groundAt(mouse.x, mouse.y); if (!g) return null;
  let x = Math.round(g.x / 2) * 2, z = Math.round(g.z / 2) * 2;
  if (BUILDINGS[placing].onOil) { const o = G.oil.filter(o => !o.taken).sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z))[0]; if (o && Math.hypot(o.x - g.x, o.z - g.z) < 8) { x = o.x; z = o.z; } }
  return [x, z];
}
function tryPlace() {
  const p = ghostPos(); if (!p) return;
  const b = placeBuilding(G.me, placing, p[0], p[1]);
  if (b) { uiSound('click'); cancelPlace(); }
  else { log(BUILDINGS[placing].onOil ? 'Il faut une tache de pétrole libre près de ta base' : 'Emplacement impossible : trop loin de ta base ou occupé'); uiSound('error'); }
}

// ---------- Barre latérale ----------
const sideBtns = [];
function buildSidebar() {
  const P = G.players[G.me];
  const mk = (parent, key, label, cost, onL, onR) => {
    const b = document.createElement('button'); b.className = 'it';
    b.innerHTML = `<svg viewBox="0 0 34 22">${ICONS[key]}</svg><span>${label}</span><span class="cost">$${cost}</span><span class="q" hidden></span><span class="pg"></span>`;
    b.onclick = onL; b.oncontextmenu = e => { e.preventDefault(); onR?.(); };
    $(parent).appendChild(b); sideBtns.push({ b, key }); return b;
  };
  for (const t of ['barracks', 'factory', 'derrick', 'turret', 'helipad']) mk('build', t, BUILDINGS[t].name.replace(' pétrolier', '').replace(' de blindés', ''), BUILDINGS[t].cost, () => startPlace(t), cancelPlace);
  for (const k of ['inf', 'rocket', 'tank', 'arty', 'heli']) {
    const st = unitStats(k, P.faction);
    mk({ barracks: 'prod-inf', factory: 'prod-veh', helipad: 'prod-air' }[UNITS[k].from], k, st.name, st.cost, () => queue(k), () => unqueue(k));
  }
}
function producers(kind) {
  const from = UNITS[kind].from;
  return G.buildings.filter(b => b.owner === G.me && b.type === from && b.progress >= 1 && !b.dead);
}
function queue(kind) {
  const ps = producers(kind);
  if (!ps.length) { log(`Construis d'abord : ${BUILDINGS[UNITS[kind].from].name}`); uiSound('error'); return; }
  ps.sort((a, b) => a.queue.length - b.queue.length);
  if (!ps[0].queueUnit(kind)) { log('Fonds insuffisants'); uiSound('error'); } else uiSound('click');
}
function unqueue(kind) {
  for (const b of producers(kind)) {
    const i = b.queue.lastIndexOf(kind);
    if (i >= 0) { b.queue.splice(i, 1); if (i === 0) b.prod = 0; G.players[G.me].money += unitStats(kind, G.players[G.me].faction).cost; return; }
  }
}
export function refreshSidebar() {
  const P = G.players[G.me];
  for (const { b, key } of sideBtns) {
    if (BUILDINGS[key]) {
      const st = BUILDINGS[key];
      const req = !st.needs || G.buildings.some(x => x.owner === G.me && x.type === st.needs && x.progress >= 1 && !x.dead);
      b.disabled = P.money < st.cost || !req || !G.buildings.some(x => x.owner === G.me && !x.dead);
      b.classList.toggle('arm', placing === key);
    } else {
      const ps = producers(key), st = unitStats(key, P.faction);
      b.disabled = !ps.length || P.money < st.cost && !ps.some(p => p.queue.includes(key));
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
  if (!sel.length) { el.innerHTML = '<span class="sm">Rien de sélectionné. Clique sur une unité ou trace un cadre.</span>'; return; }
  if (sel.length === 1) {
    const e = sel[0];
    const owner = e.owner >= 0 ? FACTIONS[G.players[e.owner].faction].name : 'Civil';
    const name = e.isUnit ? e.stats.name : e.stats.name;
    let extra = '';
    if (e.isBuilding && e.progress < 1) extra = `Construction ${Math.round(e.progress * 100)} %`;
    else if (e.isBuilding && e.queue?.length) extra = `Production : ${e.queue.length} en file`;
    else if (e.isBuilding && e.stats.income) extra = `Revenu +${e.stats.income}/s`;
    else if (e.isUnit) extra = `Portée ${Math.round(e.stats.range)} · Dégâts ${Math.round(e.stats.dmg)}`;
    if (e.isBuilding && e.owner === G.me && e.stats.produces) extra += '<br>Clic droit au sol : point de ralliement';
    el.innerHTML = `<div class="n"></div><div class="sm">${owner}</div><div class="bar"><i style="width:${hpFrac(e) * 100}%;background:${barColor(hpFrac(e))}"></i></div><div class="sm">${Math.max(0, Math.round(e.hp))} / ${e.maxHp} PV</div><div class="sm">${extra}</div>`;
    el.querySelector('.n').textContent = name;
  } else {
    const counts = {};
    for (const s of sel) if (s.isUnit) counts[s.stats.name] = (counts[s.stats.name] || 0) + 1;
    el.innerHTML = `<div class="n">${sel.length} unités</div>` + Object.entries(counts).map(([k, v]) => `<div class="sm">${v} × ${k}</div>`).join('');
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
    mctx.fillStyle = FACTIONS[G.players[b.owner].faction].css;
    mctx.fillRect(mx(b.x) - b.w * s / 2, mx(b.z) - b.d * s / 2, Math.max(4, b.w * s), Math.max(4, b.d * s));
  }
  for (const u of G.units) if (!u.dead && !u.hidden) {
    mctx.fillStyle = G.selection.has(u) ? '#fff' : FACTIONS[G.players[u.owner].faction].css;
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
let miniT = 0, infoT = 0, lastAng = 0;
export function updateUI(dt) {
  const P = G.players[G.me];
  $('t-money').textContent = '$' + Math.floor(P.money);
  $('t-inc').textContent = `+${Math.round(P.income)}/s`;
  // fantôme de construction
  if (placing && ghost) {
    const p = ghostPos();
    if (p) {
      const st = BUILDINGS[placing];
      ghost.position.set(p[0], G.terrain.height(p[0], p[1]) + st.h / 2, p[1]);
      ghost.material.color.setHex(canPlace(G.me, placing, p[0], p[1]) && P.money >= st.cost ? 0x50ff50 : 0xff4040);
    }
  }
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i]; f.t -= dt; f.m.scale.setScalar(1 + (0.5 - f.t) * 3); f.m.material.opacity = f.t * 2;
    if (f.t <= 0) { G.scene.remove(f.m); flashes.splice(i, 1); }
  }
  const selB = [...G.selection].find(s => s.isBuilding && s.owner === G.me && s.stats.produces);
  rallyMarker.visible = !!selB;
  if (selB) rallyMarker.position.set(selB.rally[0], G.terrain.groundY(selB.rally[0], selB.rally[1]) + 1.2 + Math.sin(G.time * 4) * 0.2, selB.rally[1]);

  miniT -= dt; if (miniT <= 0 || G.camAngle !== lastAng) { if (miniT <= 0) { miniT = 0.2; refreshSidebar(); } lastAng = G.camAngle; drawMini(); }
  infoT -= dt; if (infoT <= 0) { infoT = 0.25; refreshInfo(); }
  drawOverlay();
}

function drawOverlay() {
  const c = octx; c.clearRect(0, 0, ov.width, ov.height);
  const v = V();
  const bar = (e, y, w) => {
    const p = toScreen(e.x, y, e.z, v); if (!p.front) return;
    const f = hpFrac(e);
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, 5);
    c.fillStyle = barColor(f); c.fillRect(p.x - w / 2, p.y, w * f, 3);
    if (e.isBuilding && e.progress < 1) { c.fillStyle = '#d4a23a'; c.fillRect(p.x - w / 2, p.y + 5, w * e.progress, 3); }
  };
  for (const u of G.units) if (!u.dead && !u.hidden && (G.selection.has(u) || u.hp < u.maxHp)) bar(u, entityY(u) + (u.vehicle ? 2.4 : u.air ? 2.6 : 1.6), u.vehicle || u.air ? 34 : 20);
  for (const b of G.buildings) if (!b.dead && !b.hidden && (G.selection.has(b) || b.hp < b.maxHp || b.progress < 1)) bar(b, b.y + b.stats.h + 2, 60);
  for (const b of G.props) if (!b.dead && G.selection.has(b)) bar(b, b.y + 8, 50);
  if (mouse.down && mouse.box) {
    c.strokeStyle = '#7dff86'; c.lineWidth = 1; c.fillStyle = 'rgba(125,255,134,.08)';
    const x = Math.min(mouse.sx, mouse.x), y = Math.min(mouse.sy, mouse.y), w = Math.abs(mouse.x - mouse.sx), h = Math.abs(mouse.y - mouse.sy);
    c.fillRect(x, y, w, h); c.strokeRect(x + 0.5, y + 0.5, w, h);
  }
}
