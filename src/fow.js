// Brouillard de guerre : grille de visibilité (noir = jamais vu, sombre = exploré, clair = vu maintenant).
// Une texture est échantillonnée par tous les matériaux du décor via patchMaterial().
import { G, allied } from './state.js';
import { visibleTo } from './entities.js';
import { BUILDING_SIGHT } from './config.js';

const CELL = 4;
export const FOW = { uniforms: { fowTex: { value: null }, fowSize: { value: 1 }, fowOn: { value: 1 } } };

export function initFow(size) {
  const THREE = G.THREE;
  const n = Math.ceil(size / CELL);
  FOW.n = n; FOW.size = size; FOW.half = size / 2;
  FOW.explored = new Uint8Array(n * n);
  FOW.visible = new Uint8Array(n * n);
  FOW.data = new Uint8Array(n * n);
  const tex = new THREE.DataTexture(FOW.data, n, n, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  FOW.tex = tex;
  FOW.uniforms.fowTex.value = tex;
  FOW.uniforms.fowSize.value = size;
  FOW.uniforms.fowOn.value = G.opts.fow ? 1 : 0;
  FOW.t = 0;
}

// Ajoute l'assombrissement du brouillard à un matériau Three.js standard.
export function patchMaterial(m) {
  if (m.userData.fow) return m;
  m.userData.fow = true;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    Object.assign(sh.uniforms, FOW.uniforms);
    sh.vertexShader = 'varying vec2 vFowXZ;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 fowW = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        fowW = instanceMatrix * fowW;
      #endif
      vFowXZ = (modelMatrix * fowW).xz;`);
    sh.fragmentShader = 'varying vec2 vFowXZ;\nuniform sampler2D fowTex;\nuniform float fowSize;\nuniform float fowOn;\n' +
      sh.fragmentShader.replace(/}\s*$/, `  if (fowOn > 0.5) { float fv = texture2D(fowTex, vFowXZ / fowSize + 0.5).r; gl_FragColor.rgb *= mix(0.08, 1.0, smoothstep(0.0, 1.0, fv)); }
}`);
  };
  m.customProgramCacheKey = () => 'fow';
  return m;
}

export function isVisible(x, z) {
  if (!G.opts.fow) return true;
  const i = Math.floor((x + FOW.half) / CELL), j = Math.floor((z + FOW.half) / CELL);
  if (i < 0 || j < 0 || i >= FOW.n || j >= FOW.n) return false;
  return FOW.visible[j * FOW.n + i] === 1;
}
export function isExplored(x, z) {
  if (!G.opts.fow) return true;
  const i = Math.floor((x + FOW.half) / CELL), j = Math.floor((z + FOW.half) / CELL);
  if (i < 0 || j < 0 || i >= FOW.n || j >= FOW.n) return false;
  return FOW.explored[j * FOW.n + i] === 1;
}

function stamp(x, z, r) {
  const n = FOW.n, ci = (x + FOW.half) / CELL, cj = (z + FOW.half) / CELL, rc = r / CELL, r2 = rc * rc;
  const i0 = Math.max(0, Math.floor(ci - rc)), i1 = Math.min(n - 1, Math.ceil(ci + rc));
  const j0 = Math.max(0, Math.floor(cj - rc)), j1 = Math.min(n - 1, Math.ceil(cj + rc));
  for (let j = j0; j <= j1; j++) {
    const dj = j + 0.5 - cj;
    for (let i = i0; i <= i1; i++) {
      const di = i + 0.5 - ci;
      if (di * di + dj * dj <= r2) { const k = j * n + i; FOW.visible[k] = 1; FOW.explored[k] = 1; }
    }
  }
}

export function updateFow(dt) {
  if (!FOW.n) return;
  FOW.t -= dt;
  if (FOW.t > 0) return;
  FOW.t = 0.2;
  const me = G.me;
  FOW.uniforms.fowOn.value = G.opts.fow ? 1 : 0;
  if (G.opts.fow) {
    FOW.visible.fill(0);
    for (const u of G.units) if (allied(u.owner, me) && !u.dead) stamp(u.x, u.z, u.stats.sight || 26);
    for (const b of G.buildings) if (allied(b.owner, me) && !b.dead && !b.stats.mines) stamp(b.x, b.z, b.stats.obstacle ? 8 : b.stats.weapon ? 34 : BUILDING_SIGHT + Math.max(b.w, b.d) / 2);
    if (G.reveal) for (const r of G.reveal) if (r.t > G.time && allied(r.owner, me)) stamp(r.x, r.z, r.r);
    const d = FOW.data, v = FOW.visible, e = FOW.explored;
    for (let k = 0; k < d.length; k++) {
      const target = v[k] ? 255 : e[k] ? 110 : 0;
      const diff = target - d[k];
      if (diff) d[k] = Math.abs(diff) < 6 ? target : d[k] + (diff >> 1);
    }
    FOW.tex.needsUpdate = true;
  }
  // visibilité des entités adverses
  const sig = G.players[me].tech.has('sigint');
  for (const u of G.units) {
    if (u.dropY > 0 && allied(u.owner, me)) { u.mesh.visible = true; u.hidden = false; continue; }
    const show = allied(u.owner, me) || (isVisible(u.x, u.z) && visibleTo(u, me));
    u.mesh.visible = show; u.hidden = !show;
  }
  for (const b of G.buildings) {
    if (allied(b.owner, me)) { b.hidden = false; b.parts.group.visible = true; continue; }
    if (b.stats.mines) { const v = visibleTo(b, me) && isVisible(b.x, b.z); b.parts.group.visible = v; b.hidden = !v; continue; }
    if (isVisible(b.x, b.z) || sig) b.seen = true;
    b.parts.group.visible = !!b.seen || !G.opts.fow; b.hidden = !b.seen && G.opts.fow;
  }
}
