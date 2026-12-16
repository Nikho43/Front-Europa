// Point d'entrée : menu, création de la partie, boucle de jeu.
import * as THREE from 'three';
import { G, rand } from './state.js';
import { FACTIONS, MAP_SIZES, VILLAGES, WEATHERS, DIFFICULTY, BUILDINGS, START_MONEY } from './config.js';
import { initFow, updateFow } from './fow.js';
import { scatterDecor } from './decor.js';
import { processPaths } from './pathfinding.js';
import { createTerrain } from './terrain.js';
import { initEffects, updateEffects, initTracks, updateTracks } from './effects.js';
import { initWeather, updateWeather } from './weather.js';
import { Unit, Building } from './entities.js';
import { updateProjectiles } from './combat.js';
import { initAI, updateAI } from './ai.js';
import { initUI, updateUI, updateCamera, centerOn, log } from './ui.js';
import { initAudio } from './audio.js';

G.THREE = THREE;
const $ = id => document.getElementById(id);

// ---------- Menu ----------
const choices = {
  faction: Object.values(FACTIONS).map(f => [f.id, f.name, f.css, { nato: 'Blindés robustes, missiles longue portée', russia: 'Chars puissants et moins chers, artillerie lourde', china: 'Infanterie nombreuse et bon marché, chars rapides' }[f.id]]),
  size: [['small', 'Petite'], ['medium', 'Moyenne'], ['large', 'Grande']],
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
$('start').onclick = () => {
  G.opts.gore = $('o-gore').checked;
  G.opts.fow = $('o-fow').checked;
  $('menu').style.display = 'none';
  $('hud').style.display = 'block';
  initAudio();
  startGame();
};
$('end-b').onclick = () => location.reload();

// ---------- Partie ----------
function startGame() {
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
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.5, 1600);
  Object.assign(G, { renderer, scene, camera });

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
  initFow(size);
  const T = createTerrain(size, W.ground, Math.floor(rand(1, 1e9)), VILLAGES[G.opts.size]);
  initEffects();
  initTracks();
  initWeather(W.precip);

  // Joueurs : moi + les deux autres factions
  const others = Object.keys(FACTIONS).filter(f => f !== G.opts.faction);
  const facs = [G.opts.faction, ...others];
  G.players = facs.map((f, i) => ({ faction: f, money: START_MONEY, income: 0, isAI: i > 0, alive: true,
    incomeMul: i > 0 ? DIFFICULTY[G.opts.difficulty] : 1, prodMul: i > 0 ? Math.sqrt(DIFFICULTY[G.opts.difficulty]) : 1 }));
  G.me = 0;
  G.players.forEach((P, i) => {
    const b = T.bases[i];
    new Building(i, 'hq', b.x, b.z, true);
    const toC = Math.atan2(T.village.z - b.z, T.village.x - b.x);
    const fx = b.x + Math.cos(toC) * 14, fz = b.z + Math.sin(toC) * 14;
    const start = [['inf', 4], ['rocket', 2], ['tank', 1]];
    let k = 0;
    for (const [kind, n] of start) for (let m = 0; m < n; m++, k++) {
      const u = new Unit(i, kind, fx + ((k % 4) - 1.5) * 2.6, fz + Math.floor(k / 4) * 3 - 1.5);
      u.heading = Math.atan2(Math.cos(toC), Math.sin(toC));
    }
    if (P.isAI) initAI(P);
  });
  T.villages.slice(1).forEach((v, i) => (v.industrial = i % 3 === 0));
  buildVillage(T);
  scatterDecor(T);

  const myBase = T.bases[0];
  G.camTarget = { x: myBase.x + (T.village.x - myBase.x) * 0.12, z: myBase.z + (T.village.z - myBase.z) * 0.12 };
  G.camZoom = 55;
  G.camAngle = Math.atan2(myBase.x - T.village.x, myBase.z - T.village.z);   // regarder vers le centre
  $('t-fac').textContent = FACTIONS[G.opts.faction].name;
  document.documentElement.style.setProperty('--team', FACTIONS[G.opts.faction].css);
  $('t-others').textContent = 'contre ' + others.map(f => FACTIONS[f].name).join(' et ');
  initUI();
  log('Déployé. Construis une caserne et des derricks sur le pétrole.');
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
  if (!G.over) step(dt);
  updateCamera(dt);
  const so = G.sunOffset, sh = Math.max(80, G.camZoom * 1.5);
  G.sun.position.set(G.camTarget.x + so[0], so[1], G.camTarget.z + so[2]);
  G.sun.target.position.set(G.camTarget.x, 0, G.camTarget.z);
  const sc = G.sun.shadow.camera;
  if (sc.right !== sh) { sc.left = sc.bottom = -sh; sc.right = sc.top = sh; sc.far = 400; sc.updateProjectionMatrix(); }
  updateFow(dt);
  updateUI(dt);
  G.renderer.render(G.scene, G.camera);
}

function step(dt) {
  G.time += dt;
  processPaths(5);
  // économie
  G.players.forEach((P, i) => {
    let inc = 0;
    for (const b of G.buildings) if (b.owner === i && !b.dead && b.progress >= 1 && b.stats.income) inc += b.stats.income;
    P.income = inc * P.incomeMul;
    P.money += P.income * dt;
    if (P.isAI && P.alive) updateAI(P, dt);
  });
  for (const u of G.units) if (!u.dead) u.update(dt);
  separate();
  for (const b of G.buildings) if (!b.dead) b.update(dt);
  updateProjectiles(dt);
  G.units = G.units.filter(u => !u.dead);
  G.buildings = G.buildings.filter(b => !b.dead);
  G.props = G.props.filter(b => !b.dead);
  updateEffects(dt);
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
      if (a.air !== b.air) continue;
      const dx = b.x - a.x, dz = b.z - a.z, r = (a.stats.radius + b.stats.radius) * 0.9;
      if (dx > r || dx < -r || dz > r || dz < -r) continue;
      const d = Math.hypot(dx, dz) || 0.01;
      if (d >= r) continue;
      const push = (r - d) * 0.5, nx = dx / d * push, nz = dz / d * push;
      const wa = a.vehicle && !b.vehicle ? 0.15 : b.vehicle && !a.vehicle ? 0.85 : 0.5;
      const ax = a.x - nx * 2 * wa, az = a.z - nz * 2 * wa, bx = b.x + nx * 2 * (1 - wa), bz = b.z + nz * 2 * (1 - wa);
      if (a.air || T.walkable(...T.cellOf(ax, az))) { a.x = ax; a.z = az; }
      if (b.air || T.walkable(...T.cellOf(bx, bz))) { b.x = bx; b.z = bz; }
    }
  }
}

function checkEnd() {
  G.players.forEach((P, i) => {
    if (P.alive && !G.buildings.some(b => b.owner === i)) {
      P.alive = false;
      if (i !== G.me) log(`${FACTIONS[P.faction].name} est éliminée !`);
      for (const u of G.units) if (u.owner === i) u.takeDamage(9999, null, 'shell', u.x, u.z);
    }
  });
  const me = G.players[G.me];
  if (!me.alive) end(false);
  else if (G.players.every((P, i) => i === G.me || !P.alive)) end(true);
}
function end(win) {
  G.over = true;
  $('end').style.display = 'grid';
  $('end-t').textContent = win ? 'Victoire' : 'Défaite';
  $('end-p').textContent = win ? 'Les deux autres puissances sont écrasées. L\'Europe est à toi.' : 'Ta base est tombée. Les ruines fument encore.';
}

// accès console pour le débogage
window.G = G;
window.RTS = { Unit, Building, centerOn, step };
