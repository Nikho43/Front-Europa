// Sauvegarde et chargement : la carte est régénérée à partir de sa graine, puis l'état des camps est rétabli.
import { G } from './state.js';
import { FOW } from './fow.js';
import { FACTIONS } from './config.js';

const KEY = 'front-europa-save-', MARK = 'FE-LOAD:';
export const SLOTS = ['auto', '1', '2', '3'];
let store;
function ls() {
  if (store !== undefined) return store;
  try { const s = window.localStorage; s.setItem('fe-t', '1'); s.removeItem('fe-t'); store = s; } catch { store = null; }
  return store;
}
export const canStore = () => !!ls();
const r1 = v => Math.round(v * 10) / 10;

function snapUnit(u) {
  const o = { k: u.kind, o: u.owner, x: r1(u.x), z: r1(u.z), hp: r1(u.hp), h: +u.heading.toFixed(2) };
  if (u.fuel != null) o.f = +u.fuel.toFixed(3);
  if (u.ammo) o.a = u.ammo;
  if (u.downed) { o.dn = 1; o.bl = r1(u.bleed || 0); }
  else if (u.dest && (u.order === 'move' || u.order === 'amove') && u.path.length) { o.d = [r1(u.dest[0]), r1(u.dest[1])]; o.or = u.order; }
  if (u.cargo?.length) o.c = u.cargo.map(snapUnit);
  return o;
}
function packBits(a) {
  const b = new Uint8Array(Math.ceil(a.length / 8));
  for (let i = 0; i < a.length; i++) if (a[i]) b[i >> 3] |= 1 << (i & 7);
  let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
  return btoa(s);
}
function unpackBits(str, a) {
  const s = atob(str);
  for (let i = 0; i < a.length; i++) a[i] = (s.charCodeAt(i >> 3) >> (i & 7)) & 1;
}

export function snapshot() {
  const me = G.players[G.me];
  return {
    v: 1, date: Date.now(), time: Math.round(G.time), seed: G.seed, opts: { ...G.opts }, slots: G.slots.map(s => ({ ...s })),
    label: `${FACTIONS[me.faction].name} · ${G.units.filter(u => u.owner === G.me).length} unités`,
    cam: { x: r1(G.camTarget.x), z: r1(G.camTarget.z), zoom: r1(G.camZoom), a: +G.camAngle.toFixed(3) },
    players: G.players.map(P => ({ money: Math.round(P.money), tech: [...P.tech], cd: P.cd, cp: P.cp, alive: P.alive, blackoutT: P.blackoutT, ai: P.ai ? JSON.parse(JSON.stringify(P.ai)) : null })),
    units: G.units.filter(u => !u.dead).map(snapUnit),
    buildings: G.buildings.filter(b => !b.dead).map(b => ({ t: b.type, o: b.owner, x: r1(b.x), z: r1(b.z), hp: r1(b.hp), p: +b.progress.toFixed(3), q: b.queue.slice(), pr: +(b.prod || 0).toFixed(2), r: b.rally, ch: b.charge ? +b.charge.toFixed(3) : 0, s: b.seen ? 1 : 0, ro: b.rot || 0 })),
    props: G.props.filter(p => !p.dead).map(p => [p.pid, Math.round(p.hp), p.owner, p.seen ? 1 : 0]),
    fow: packBits(FOW.explored),
  };
}

// Rétablit l'état après la génération de la carte (appelé par startGame).
export function restore(S, { Unit, Building }) {
  G.loading = true;
  G.time = S.time;
  S.players.forEach((d, i) => {
    const P = G.players[i]; if (!P) return;
    P.money = d.money; P.tech = new Set(d.tech); P.cd = d.cd || {}; P.cp = d.cp || 0; P.alive = d.alive; P.blackoutT = d.blackoutT;
    if (P.ai && d.ai) Object.assign(P.ai, d.ai);
  });
  // maisons et bâtiments neutres : détruits, abîmés ou capturés
  const alive = new Map(S.props.map(p => [p[0], p]));
  for (const p of G.props.slice()) {
    const d = alive.get(p.pid);
    if (!d) { p.destroy(p.x, p.z); continue; }
    if (d[2] >= 0 && G.players[d[2]]) p.capture(d[2]);
    if (d[1] < p.hp - 1) { p.hp = d[1]; p.takeDamage(0, null, 'shell'); }
    p.seen = !!d[3];
  }
  G.props = G.props.filter(p => !p.dead);
  for (const d of S.buildings) {
    if (!G.players[d.o]) continue;
    const b = new Building(d.o, d.t, d.x, d.z, d.p >= 1, d.ro || 0);
    b.progress = d.p; if (d.p < 1) b.setBuildScale();
    b.queue = d.q || []; b.prod = d.pr || 0; if (d.r) b.rally = d.r; b.charge = d.ch || 0; b.seen = !!d.s;
    if (d.hp < b.maxHp - 1) { b.hp = d.hp; if (d.p >= 1) b.takeDamage(0, null, 'shell'); } else b.hp = d.p >= 1 ? b.maxHp : d.hp;
  }
  const mk = (d) => {
    const u = new Unit(d.o, d.k, d.x, d.z);
    u.hp = Math.min(u.maxHp, d.hp); u.heading = u.turretA = d.h;
    if (d.f != null && u.fuel != null) u.fuel = d.f;
    if (d.a != null) u.ammo = d.a;
    return u;
  };
  for (const d of S.units) {
    if (!G.players[d.o]) continue;
    const u = mk(d);
    if (d.c && u.cargo) for (const c of d.c) u.load(mk(c));
    if (d.dn) { u.goDown(); u.bleed = d.bl || 20; }
    else if (d.d) { if (d.or === 'amove') u.amoveTo(d.d[0], d.d[1]); else u.moveTo(d.d[0], d.d[1]); }
    u.place();
  }
  if (S.fow && FOW.explored) { try { unpackBits(S.fow, FOW.explored); } catch {} }
  Object.assign(G.camTarget, { x: S.cam.x, z: S.cam.z }); G.camZoom = S.cam.zoom; G.camAngle = S.cam.a;
  G.loading = false;
}

// ---------- Emplacements ----------
export function writeSlot(slot) {
  const s = ls(); if (!s || !G.scene || G.over) return false;
  try { s.setItem(KEY + slot, JSON.stringify(snapshot())); return true; } catch { return false; }
}
export function readSlot(slot) { try { return JSON.parse(ls()?.getItem(KEY + slot) || 'null'); } catch { return null; } }
export function slotInfo(slot) {
  const d = readSlot(slot); if (!d || d.v !== 1) return null;
  return { label: d.label, time: d.time, date: d.date };
}
export function deleteSlot(slot) { ls()?.removeItem(KEY + slot); }
export function downloadSave() {
  const blob = new Blob([JSON.stringify(snapshot())], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `front-europa-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export async function readFile(file) {
  const d = JSON.parse(await file.text());
  if (d?.v !== 1 || !d.units || !d.opts) throw new Error('fichier non reconnu');
  return d;
}
// Le chargement repart d'une page neuve : la sauvegarde voyage dans window.name.
export function requestLoad(data) { window.name = MARK + JSON.stringify(data); location.reload(); }
export function pendingLoad() {
  const n = window.name || '';
  if (!n.startsWith(MARK)) return null;
  window.name = '';
  try { const d = JSON.parse(n.slice(MARK.length)); return d?.v === 1 ? d : null; } catch { return null; }
}
// générateur pseudo-aléatoire à graine, pour retrouver la même carte
export function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
