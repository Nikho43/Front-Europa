// Point d'entrée : menu, création de la partie, boucle de jeu.
import * as THREE from 'three';
import { restore, pendingLoad, seeded } from './save.js';
import { initPauseMenu, initMenuLoad, togglePause, autosave, loadSettings } from './menu.js';
import { loadModels, updateMixers } from './gltf.js';
import { initPost, renderPost } from './post.js';
import { G, rand, hostile, allied } from './state.js';
import { FACTIONS, MAP_SIZES, VILLAGES, WEATHERS, DIFFICULTY, BUILDINGS, START_MONEY, PLAYER_COLORS } from './config.js';
import { initFow, updateFow } from './fow.js';
import { scatterDecor } from './decor.js';
import { processPaths } from './pathfinding.js';
import { createTerrain } from './terrain.js';
import { initEffects, updateEffects, initTracks, updateTracks } from './effects.js';
import { initWeather, updateWeather } from './weather.js';
import { Unit, Building, auras, assignRescuers, distTo } from './entities.js';
import { updatePowers, aiPowers } from './powers.js';
import { updateProjectiles } from './combat.js';
import { initAI, updateAI } from './ai.js';
import { initUI, updateUI, updateCamera, centerOn, log } from './ui.js';
import { initAudio, setVolume } from './audio.js';

G.THREE = THREE;
const $ = id => document.getElementById(id);

// ---------- Menu ----------
const choices = {
  faction: Object.values(FACTIONS).map(f => [f.id, f.name, f.css, f.bonus]),
  size: [['small', 'Petite'], ['medium', 'Moyenne'], ['large', 'Grande (1,6 km)']],
  weather: Object.entries(WEATHERS).map(([k, w]) => [k, w.name]),
  difficulty: [['easy', 'Facile'], ['normal', 'Normale'], ['hard', 'Difficile']],
};
for (const [key, list] of Object.entries(choices)) {
  const box = $('o-' + key);
  box.innerHTML = list.map(([id, name, css, desc]) => key === 'faction'
    ? `<button data-v="${id}"><i style="background:${css}"></i>${name}<small>${desc}</small></button>`
    : `<button data-v="${id}">${name}</button>`).join('');
  const sync = () => box.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === G.opts[key]));
  box.onclick = e => { const b = e.target.closest('button'); if (b) { G.opts[key] = b.dataset.v; sync(); } };
  sync();
}
// Emplacements des IA : faction et équipe (même équipe que toi = allié)
G.slots = [{ faction: 'russia', team: 2 }, { faction: 'china', team: 3 }];
function renderSlots() {
  const box = $('o-slots');
  box.innerHTML = '';
  G.slots.forEach((sl, i) => {
    const row = document.createElement('div'); row.className = 'slot';
    const fac = document.createElement('select'); fac.setAttribute('aria-label', `Faction de l'IA ${i + 1}`);
    fac.innerHTML = Object.values(FACTIONS).map(f => `<option value="${f.id}"${f.id === sl.faction ? ' selected' : ''}>${f.name}</option>`).join('');
    fac.onchange = () => { sl.faction = fac.value; renderSlots(); };
    const team = document.createElement('select'); team.setAttribute('aria-label', `Équipe de l'IA ${i + 1}`);
    team.innerHTML = [1, 2, 3, 4, 5, 6].map(t => `<option value="${t}"${t === sl.team ? ' selected' : ''}>${t === 1 ? 'Alliée (équipe 1)' : 'Ennemie, équipe ' + t}</option>`).join('');
    team.onchange = () => { sl.team = +team.value; renderSlots(); };
    const lab = document.createElement('span'); lab.className = 'sl-n'; lab.textContent = `IA ${i + 1}`;
    lab.style.borderColor = FACTIONS[sl.faction].css;
    const del = document.createElement('button'); del.textContent = '×'; del.title = 'Retirer'; del.setAttribute('aria-label', `Retirer l'IA ${i + 1}`);
    del.disabled = G.slots.length <= 1; del.onclick = () => { G.slots.splice(i, 1); renderSlots(); };
    row.append(lab, fac, team, del); box.appendChild(row);
  });
  $('add-slot').disabled = G.slots.length >= 5;
  const enemies = G.slots.filter(s => s.team !== 1).length;
  $('slot-sum').textContent = enemies ? `${G.slots.length - enemies} allié(s), ${enemies} ennemi(s) dans ${new Set(G.slots.filter(s => s.team !== 1).map(s => s.team)).size} camp(s)` : 'Il faut au moins une IA ennemie';
  $('start').disabled = !enemies;
}
$('add-slot').onclick = () => { if (G.slots.length < 5) { G.slots.push({ faction: ['nato', 'russia', 'china'][G.slots.length % 3], team: G.slots.length + 2 }); renderSlots(); } };
renderSlots();

loadSettings();
$('start').onclick = () => { G.opts.fow = $('o-fow').checked; launch(null); };
function launch(save) {
  initAudio(); setVolume(G.opts.vol);
  const L = $('loading'), bar = $('load-bar');
  const TIPS = ['Les obus de char sont faits pour le blindé : contre l\'infanterie, envoie mitrailleuses et IFV.',
    'Hélicos et blindés consomment du carburant : garde un camion de ravitaillement près du front.',
    'Les soldats blessés peuvent être ramenés par un camarade ou soignés par un médecin.',
    'Un espion infiltré dans une centrale plonge la base ennemie dans le noir.',
    'Survole un ennemi pour le voir détouré en rouge. Pastille verte : toi, bleue : allié, rouge : ennemi.'];
  $('load-tip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  L.style.display = 'block'; bar.style.width = '12%';
  $('menu').style.display = 'none';
  // deux images pour afficher l'écran avant la génération (synchrone) de la carte
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(async () => {
    await loadModels(f => (bar.style.width = (12 + f * 23) + '%'));
    bar.style.width = '35%';
    await new Promise(r => setTimeout(r, 30));
    startGame(save);
    bar.style.width = '100%';
    $('hud').style.display = 'block';
    setTimeout(() => { L.style.transition = 'opacity .6s'; L.style.opacity = '0'; setTimeout(() => (L.style.display = 'none'), 650); }, 450);
  }, 60)));
}
initMenuLoad();
const pending = pendingLoad();
if (pending) { Object.assign(G.opts, pending.opts); loadSettings(); G.slots = pending.slots; launch(pending); }
$('end-b').onclick = () => location.reload();

// ---------- Partie ----------
function startGame(save) {
  const W = WEATHERS[G.opts.weather];
  const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(W.sky);
  scene.fog = new THREE.FogExp2(W.fog, W.fogDensity);
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.5, 2400);
  Object.assign(G, { renderer, scene, camera });
  initPost(renderer, scene, camera, G.opts.gfx || 'std');

  scene.add(new THREE.HemisphereLight(0xb4b9bd, 0x3a352d, W.amb));
  const sun = new THREE.DirectionalLight(W.sunColor, W.sun);
  G.sunOffset = W.sunLow ? [140, 60, 40] : [60, 110, 35];
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 300 });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.4;
  scene.add(sun, sun.target);
  G.sun = sun;

  const size = MAP_SIZES[G.opts.size];
  const roster = [{ faction: G.opts.faction, team: 1, ai: false }, ...G.slots.map(s => ({ ...s, ai: true }))];
  initFow(size);
  // carte reproductible : tout le hasard de la génération vient de la graine
  const seed = G.seed = save ? save.seed : Math.floor(rand(1, 1e9)), realRandom = Math.random;
  Math.random = seeded(seed);
  const T = createTerrain(size, W.ground, seed, VILLAGES[G.opts.size], roster.length);
  initEffects();
  initTracks();
  initWeather(W.precip);

  // Joueurs : moi + les IA choisies au menu. Couleur de faction, ou une autre si elle est déjà prise.
  const used = new Set();
  G.players = roster.map((r, i) => {
    const Fd = FACTIONS[r.faction];
    let col = PLAYER_COLORS.find(c => c[0] === Fd.css && !used.has(c[0])) || PLAYER_COLORS.find(c => !used.has(c[0]));
    used.add(col[0]);
    return { faction: r.faction, team: r.team, color: col[1], css: col[0], F: { ...Fd, color: col[1], css: col[0] },
      money: START_MONEY, income: 0, isAI: r.ai, alive: true, tech: new Set(), cd: {}, cp: 0, powGen: 0, powUse: 0, lowPower: false,
      incomeMul: r.ai && r.team !== 1 ? DIFFICULTY[G.opts.difficulty] : 1, prodMul: r.ai && r.team !== 1 ? Math.sqrt(DIFFICULTY[G.opts.difficulty]) : 1 };
  });
  G.me = 0;
  G.players.forEach((P, i) => {
    if (P.isAI) initAI(P);
    const b = T.bases[i];
    new Building(i, 'hq', b.x, b.z, true);   // aussi au chargement : la génération des villages doit se dérouler à l'identique
    const toC = Math.atan2(T.village.z - b.z, T.village.x - b.x);
    const fx = b.x + Math.cos(toC) * 14, fz = b.z + Math.sin(toC) * 14;
    const start = [['inf', 4], ['rocket', 2], ['tank', 1]];
    let k = 0;
    for (const [kind, n] of start) for (let m = 0; m < n; m++, k++) {
      const u = new Unit(i, kind, fx + ((k % 4) - 1.5) * 2.6, fz + Math.floor(k / 4) * 3 - 1.5);
      u.heading = Math.atan2(Math.cos(toC), Math.sin(toC));
    }
  });
  Math.random = seeded(seed + 7);
  T.villages.slice(1).forEach((v, i) => (v.industrial = i % 3 === 0));
  buildVillage(T);
  scatterDecor(T);
  Math.random = realRandom;
  if (save) {   // la base de départ est remplacée par celle de la sauvegarde
    for (const b of G.buildings.splice(0)) { T.mark(b.x, b.z, b.w, b.d, -1); scene.remove(b.parts.group); }
    for (const u of G.units.splice(0)) u.vanish();
  }

  const myBase = T.bases[0];
  G.camTarget = { x: myBase.x + (T.village.x - myBase.x) * 0.12, z: myBase.z + (T.village.z - myBase.z) * 0.12 };
  G.camZoom = 55;
  G.camAngle = Math.atan2(myBase.x - T.village.x, myBase.z - T.village.z);   // regarder vers le centre
  $('t-fac').textContent = FACTIONS[G.opts.faction].name;
  document.documentElement.style.setProperty('--team', FACTIONS[G.opts.faction].css);
  const foes = G.players.filter(P => P.team !== 1), friends = G.players.filter((P, i) => i > 0 && P.team === 1);
  $('t-others').textContent = 'contre ' + foes.map(P => FACTIONS[P.faction].name).join(', ') + (friends.length ? ' · alliés : ' + friends.map(P => FACTIONS[P.faction].name).join(', ') : '');
  initUI(); initPauseMenu({ surrender: () => end(false) });
  if (save) { restore(save, { Unit, Building }); log('Partie chargée.'); }
  else log('Déployé. Construis une caserne et des derricks sur le pétrole.');
  last = performance.now();
  requestAnimationFrame(loop);
}

// Villages d'Europe de l'Est : maisons le long de deux rues, immeubles soviétiques au centre, kolkhozes isolés
function buildVillage(T) {
  for (const V of T.villages) {
    const big = V === T.village;
    const { x: vx, z: vz } = V;
    const rot = rand(0, Math.PI);
    const R = big ? 3 : V.size > 0.7 ? 2 : 1;
    const toWorld = (a, b) => [vx + a * Math.cos(rot) - b * Math.sin(rot), vz + a * Math.sin(rot) + b * Math.cos(rot)];
    // immeubles dans les quartiers du centre, église, usine en périphérie
    const nBlocks = big ? 3 : V.size > 0.7 ? 1 : 0;
    const quads = [[1, 1], [-1, 1], [1, -1], [-1, -1]].sort(() => Math.random() - 0.5);
    for (let k = 0; k < nBlocks; k++) {
      const [x, z] = toWorld(quads[k][0] * 17, quads[k][1] * 13);
      if (T.areaFree(x, z, 22, 12)) new Building(-1, 'block', x, z, true);
    }
    if (big || V.size > 0.6) {
      const q = quads[3], [x, z] = toWorld(q[0] * 16, q[1] * 14);
      if (T.areaFree(x, z, 12, 17)) new Building(-1, 'church', x, z, true);
    }
    if (big || V.industrial) {
      for (let t = 0; t < 20; t++) {
        const a = rand(0, Math.PI * 2), r = rand(42, 55), x = vx + Math.cos(a) * r, z = vz + Math.sin(a) * r;
        if (T.areaFree(x, z, 28, 24) && T.roadDist(x, z) > 6 && !G.oil.some(o => Math.hypot(o.x - x, o.z - z) < 16)) { new Building(-1, 'plant', x, z, true); break; }
      }
    }
    const spots = [];
    for (let i = -R; i <= R; i++) for (const side of [-1, 1]) { spots.push([i * 10, side * 9]); spots.push([side * 9, i * 10]); }
    const seen = new Set();
    for (const [a, b] of spots) {
      const key = a + ',' + b; if (seen.has(key) || (Math.abs(a) < 6 && Math.abs(b) < 6)) continue; seen.add(key);
      if (Math.random() < 0.2) continue;
      const [x, z] = toWorld(a, b);
      if (T.areaFree(x, z, 10, 9)) new Building(-1, 'house', x, z, true);
    }
  }
  // kolkhozes et fermes isolées
  for (let k = 0; k < Math.round(T.size / 30); k++) {
    for (let t = 0; t < 30; t++) {
      const x = rand(-T.half + 20, T.half - 20), z = rand(-T.half + 20, T.half - 20);
      if (T.bases.some(b => Math.hypot(b.x - x, b.z - z) < 45) || T.roadDist(x, z) > 14 || T.roadDist(x, z) < 6) continue;
      if (G.oil.some(o => Math.hypot(o.x - x, o.z - z) < 10)) continue;
      const type = Math.random() < 0.3 ? 'barn' : 'house';
      if (T.areaFree(x, z, type === 'barn' ? 22 : 10, 10)) { new Building(-1, type, x, z, true); break; }
    }
  }
}

// ---------- Boucle ----------
let last = 0, checkT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!G.over && !G.paused) { step(dt); autosave(dt); }
  updateCamera(dt);
  const so = G.sunOffset, sh = Math.max(80, G.camZoom * 1.5);
  G.sun.position.set(G.camTarget.x + so[0], so[1], G.camTarget.z + so[2]);
  G.sun.target.position.set(G.camTarget.x, 0, G.camTarget.z);
  const sc = G.sun.shadow.camera;
  if (sc.right !== sh) { sc.left = sc.bottom = -sh; sc.right = sc.top = sh; sc.far = 400; sc.updateProjectionMatrix(); }
  updateFow(dt);
  updateUI(dt);
  renderPost(dt);
}

let auraT = 0, rescueT = 0, aiPowT = 0;
function step(dt) {
  G.time += dt;
  processPaths(5);
  // économie et énergie
  G.players.forEach((P, i) => {
    let inc = 0, gen = 0, use = 0;
    for (const b of G.buildings) if (b.owner === i && !b.dead && b.progress >= 1) {
      if (b.stats.income) inc += b.stats.income;
      const pw = b.stats.power || 0; if (pw > 0) gen += pw; else use -= pw;
    }
    P.powGen = gen; P.powUse = use;
    P.lowPower = use > gen || P.blackoutT > G.time;
    P.income = inc * P.incomeMul;
    P.money += P.income * dt;
    if (P.isAI && P.alive) updateAI(P, dt);
  });
  aiPowT -= dt;
  if (aiPowT <= 0) { aiPowT = G.opts.difficulty === 'easy' ? 9 : 3; G.players.forEach((P, i) => { if (P.isAI && P.alive) aiPowers(i); }); }
  auraT -= dt; if (auraT <= 0) { auraT = 0.5; auras(0.5); }
  rescueT -= dt; if (rescueT <= 0) { rescueT = 1; assignRescuers(); }
  updatePowers(dt);
  for (const u of G.units) if (!u.dead) u.update(dt);
  separate();
  for (const b of G.buildings) if (!b.dead) b.update(dt);
  updateProjectiles(dt);
  G.units = G.units.filter(u => !u.dead);
  G.buildings = G.buildings.filter(b => !b.dead);
  G.props = G.props.filter(b => !b.dead);
  updateEffects(dt);
  updateMixers(dt);
  updateTracks();
  G.terrain.trees.update(dt);
  G.terrain.update();
  updateWeather(dt);
  checkT -= dt;
  if (checkT <= 0) { checkT = 1; checkEnd(); }
}

// Les unités se repoussent pour ne pas s'empiler
function separate() {
  const U = G.units, T = G.terrain;
  for (let i = 0; i < U.length; i++) {
    const a = U[i];
    for (let j = i + 1; j < U.length; j++) {
      const b = U[j];
      if (a.layer !== b.layer || a.plane || a.downed || b.downed) continue;
      const dx = b.x - a.x, dz = b.z - a.z, r = (a.stats.radius + b.stats.radius) * 0.9;
      if (dx > r || dx < -r || dz > r || dz < -r) continue;
      const d = Math.hypot(dx, dz) || 0.01;
      if (d >= r) continue;
      const push = (r - d) * 0.5, nx = dx / d * push, nz = dz / d * push;
      const wa = a.vehicle && !b.vehicle ? 0.15 : b.vehicle && !a.vehicle ? 0.85 : 0.5;
      const ax = a.x - nx * 2 * wa, az = a.z - nz * 2 * wa, bx = b.x + nx * 2 * (1 - wa), bz = b.z + nz * 2 * (1 - wa);
      const ok = a.naval ? (x, z) => T.isNavXZ(x, z) : (x, z) => T.walkable(...T.cellOf(x, z));
      if (a.air || ok(ax, az)) { a.x = ax; a.z = az; }
      if (b.air || ok(bx, bz)) { b.x = bx; b.z = bz; }
    }
  }
}

function checkEnd() {
  G.players.forEach((P, i) => {
    if (P.alive && !G.buildings.some(b => b.owner === i && !b.stats.obstacle && !b.stats.mines)) {
      P.alive = false;
      if (i !== G.me) log(`${FACTIONS[P.faction].name} (${allied(i, G.me) ? 'alliée' : 'ennemie'}) est éliminée !`);
      for (const u of G.units) if (u.owner === i) u.takeDamage(9999, null, 'shell', u.x, u.z);
    }
  });
  const me = G.players[G.me];
  if (!me.alive) end(false);
  else if (G.players.every((P, i) => !P.alive || allied(i, G.me))) end(true);
}
function end(win) {
  G.over = true;
  $('end').style.display = 'grid'; $('end').className = win ? 'win' : 'lose';
  $('end-t').textContent = win ? 'Victoire' : 'Défaite';
  $('end-p').textContent = win ? 'Toutes les puissances ennemies sont écrasées. L\'Europe est à toi.' : 'Ta base est tombée. Les ruines fument encore.';
}

// accès console pour le débogage
window.G = G;
window.RTS = { Unit, Building, centerOn, step, distTo, togglePause };
import('./save.js').then(m => (window.RTS.save = m));
import('./powers.js').then(m => Object.assign(window.RTS, m));
