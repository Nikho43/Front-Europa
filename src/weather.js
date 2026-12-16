// Météo : pluie ou neige autour de la caméra.
import { G, rand } from './state.js';

let sys = null;
export function initWeather(kind) {
  if (!kind) return;
  const THREE = G.THREE, n = kind === 'rain' ? 5000 : 4000, R = 90;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * (kind === 'rain' ? 6 : 3));
  const seeds = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) seeds.set([rand(-R, R), rand(0, 70), rand(-R, R)], i * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  let obj;
  if (kind === 'rain') obj = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xaabbcc, transparent: true, opacity: 0.45 }));
  else {
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const c = cv.getContext('2d'), gr = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 32, 32);
    obj = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, opacity: 0.95 }));
  }
  obj.frustumCulled = false; G.scene.add(obj);
  sys = { kind, n, R, seeds, pos, geo };
}
export function updateWeather(dt) {
  if (!sys) return;
  const c = G.camTarget, { seeds, pos, n, R } = sys;
  const rain = sys.kind === 'rain';
  const vy = rain ? 55 : 5, t = G.time;
  for (let i = 0; i < n; i++) {
    let y = seeds[i * 3 + 1] - vy * dt;
    if (y < 0) y += 70;
    seeds[i * 3 + 1] = y;
    let x = seeds[i * 3] + (rain ? 4 : Math.sin(t + i) * 1.2) * dt, z = seeds[i * 3 + 2];
    seeds[i * 3] = x;
    // garder autour de la caméra
    const wx = c.x + ((((x - c.x) % (2 * R)) + 3 * R) % (2 * R)) - R;
    const wz = c.z + ((((z - c.z) % (2 * R)) + 3 * R) % (2 * R)) - R;
    if (rain) { pos.set([wx, y, wz, wx + 0.1, y + 1.4, wz], i * 6); }
    else pos.set([wx, y, wz], i * 3);
  }
  sys.geo.attributes.position.needsUpdate = true;
}
