// Vrais modèles (GLB faits sous Blender) : chargés depuis models/manifest.json.
// Une unité ou un bâtiment sans modèle garde sa forme procédurale.
import { G } from './state.js';
import { UNITS, BUILDINGS } from './config.js';

export const MODELS = {};   // 'nato/tank' -> { scene, clips, entry, ext, scale }
let tried = false, cloneSkinned = null;
const mixers = new Set();
export function updateMixers(dt) { for (const m of mixers) m.update(dt); }

export async function loadModels(onProgress = () => {}) {
  if (tried || G.opts.gfx === 'low') return;
  tried = true;
  let list, packed = false;
  try {
    const r = await fetch('models/manifest.json', { cache: 'no-cache' });
    if (!r.ok) return;
    const j = await r.json(); list = Array.isArray(j) ? j : j.models || []; packed = !!j.packed;
  } catch { return; }
  if (!list.length) return;
  const THREE = G.THREE;
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();
  cloneSkinned = (await import('three/addons/utils/SkeletonUtils.js')).clone;
  let done = 0; const cache = {};
  list = list.filter(e => UNITS[e.key] || BUILDINGS[e.key]);
  await Promise.allSettled(list.map(async (e) => {
    try {
      const file = e.file.startsWith('models/') ? e.file : 'models/' + e.file;
      // sur claude.ai, les .glb voyagent emballés en JSON (base64)
      const g = await (cache[file] ||= packed
        ? fetch(file + '.json').then(r => r.json()).then(j => loader.parseAsync(Uint8Array.from(atob(j.b64), c => c.charCodeAt(0)).buffer, ''))
        : loader.loadAsync(file));
      const scene = g.scene;
      scene.traverse(o => {
        if (/^(UCX|SOCKET|COL)_/i.test(o.name)) { o.visible = false; return; }
        if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) { o.material.vertexColors = false; o.material.metalness = Math.min(o.material.metalness, 0.15); o.material.roughness = Math.max(o.material.roughness, 0.75); if (!o.material.userData.fe) { o.material.userData.fe = 1; o.material.color.multiplyScalar(1.15); } } }
      });
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene), sz = box.getSize(new THREE.Vector3());
      MODELS[({ ru: 'russia', cn: 'china' }[e.faction] || e.faction) + '/' + e.key] = { scene, clips: g.animations || [], entry: e, ext: Math.max(sz.x, sz.z), minY: box.min.y, size: sz };
    } catch (err) { console.info('modèle ignoré', e.file, err.message); }
    onProgress(++done / list.length);
  }));
}

const find = (root, name, re) => {
  let hit = null;
  root.traverse(o => { if (!hit && o !== root && ((name && o.name === name) || (re && re.test(o.name)))) hit = o; });
  return hit;
};
const findAll = (root, re) => { const a = []; root.traverse(o => { if (re.test(o.name)) a.push(o); }); return a; };
function hExtent(obj) {
  const THREE = G.THREE; obj.updateMatrixWorld(true);
  const s = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
  return Math.max(s.x, s.z);
}
// pivot vertical propre autour de l'origine d'un nœud (tourelle)
function yPivot(node) {
  const p = new G.THREE.Group();
  p.position.copy(node.position); node.parent.add(p); node.position.set(0, 0, 0); p.add(node);
  return p;
}

// Unité : renvoie un groupe compatible avec le code du jeu (avant = +Z), ou null.
export function realUnit(faction, kind, proc) {
  const M = MODELS[faction + '/' + kind];
  if (!M) return null;
  const THREE = G.THREE;
  if (!M.scale) {
    const p = proc(); M.ud = p.userData;
    // la longueur procédurale sert de référence d'échelle (hors canon : on compare les coques)
    const ref = p.userData.hull || p;
    const hullNode = find(M.scene, M.entry.nodes?.hull, /^hull$/i);
    let ext = M.ext;
    if (hullNode && p.userData.hull) {
      // mesure la coque sans la tourelle
      const tur = find(hullNode, M.entry.nodes?.turret, /turret/i), was = tur?.parent;
      if (tur) was.remove(tur);
      ext = hExtent(hullNode); if (tur) was.add(tur);
    }
    M.scale = hExtent(ref) / ext * 0.85;
  }
  const g = new THREE.Group();
  const inner = M.scene.clone(true);
  inner.rotation.y = -Math.PI / 2; inner.scale.setScalar(M.scale); inner.position.y = -M.minY * M.scale;
  g.add(inner);
  const ud = g.userData; ud.real = true; ud.hull = inner;
  if (M.ud.muzzle) ud.muzzle = M.ud.muzzle;
  const tur = find(inner, M.entry.nodes?.turret, /turret/i);
  if (tur) ud.turret = yPivot(tur);
  const rot = findAll(inner, /rotor_?main/i);
  if (rot.length) ud.rotors = rot;
  const tail = find(inner, null, /rotor_?tail/i);
  if (tail) ud.tail = { rotation: { get x() { return tail.rotation.z; }, set x(v) { tail.rotation.z = v; } } };
  const radar = find(inner, null, /^anim_?radar|radar_spin/i);
  if (radar && ud.turret) ud.turret.userData.radar = radar;
  return g;
}

// Soldat animé (GLB skinné avec clips idle, run, fire, kneel, prone, death), ou null.
const SOLDIER_H = 2.25;   // hauteur des soldats du jeu, en unités
export function realSoldier(faction, kind) {
  const M = MODELS[faction + '/' + kind];
  if (!M || !cloneSkinned) return null;
  const THREE = G.THREE;
  const g = new THREE.Group();
  const inner = cloneSkinned(M.scene);
  const sc = SOLDIER_H / Math.max(0.5, M.size.y);
  inner.rotation.y = -Math.PI / 2; inner.scale.setScalar(sc); inner.position.y = -M.minY * sc;
  inner.traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = false; });
  g.add(inner);
  const ud = g.userData; ud.real = true;
  // membres factices : le code d'animation procédurale les manipule sans effet
  ud.parts = {}; for (const k of ['head', 'torso', 'legL', 'legR', 'armL', 'armR', 'gun']) g.add(ud.parts[k] = new THREE.Group());
  if (M.clips.length) {
    const mixer = new THREE.AnimationMixer(inner), acts = {};
    for (const c of M.clips) acts[c.name.toLowerCase()] = mixer.clipAction(c);
    let cur = null;
    ud.anim = {
      has: (n) => !!acts[n],
      set(name, once) {
        const a = acts[name] || acts.idle; if (!a || a === cur) return;
        a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = !!once;
        if (cur) a.crossFadeFrom(cur, 0.18, false); a.play(); cur = a;
      },
      stop(after = 4) { setTimeout(() => mixers.delete(mixer), after * 1000); },
    };
    mixer.timeScale = 0.9 + Math.random() * 0.2;
    mixers.add(mixer); ud.anim.set('idle'); mixer.update(Math.random() * 2);
  }
  return g;
}
