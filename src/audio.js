// Sons synthétisés avec WebAudio (aucun fichier audio).
import { G } from './state.js';

let ctx = null, master = null, noiseBuf = null;
const recent = {};

export function initAudio() {
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    ctx.resume?.();
  } catch { ctx = null; }
}
export function setVolume(v) { if (master) master.gain.value = v; }

function noise(dur, freq, type, vol, q = 1, decay = dur) {
  const t = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + decay);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t, Math.random()); src.stop(t + dur);
  return f;
}
function tone(f0, f1, dur, vol, type = 'sine') {
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur);
}

export function sfx(name, x, z, vol = 1) {
  if (!ctx) return;
  // atténuation selon la distance à la caméra
  const c = G.camTarget;
  const d = c ? Math.hypot(x - c.x, z - c.z) : 0;
  const zoom = G.camZoom || 60;
  const att = Math.max(0, 1 - d / (zoom * 2.2));
  if (att < 0.05) return;
  const now = performance.now();
  if (recent[name] && now - recent[name] < (name === 'rifle' ? 40 : 70)) return;
  recent[name] = now;
  const v = vol * att;
  switch (name) {
    case 'rifle': noise(0.12, 2200, 'bandpass', 0.5 * v, 0.8, 0.09); break;
    case 'cannonSmall': noise(0.25, 900, 'lowpass', 0.7 * v, 1, 0.2); break;
    case 'sniper': noise(0.35, 1500, 'bandpass', 0.9 * v, 0.6, 0.3); break;
    case 'splash': noise(0.9, 600, 'lowpass', 0.6 * v, 0.5, 0.8); break;
    case 'nuke': noise(6, 120, 'lowpass', 2.5 * vol, 0.5, 5.5); tone(50, 18, 3, 1.2 * vol); break;
    case 'laser': tone(1400, 300, 1.5, 0.25 * vol, 'sawtooth'); noise(1.5, 3000, 'highpass', 0.3 * vol, 0.5, 1.4); break;
    case 'alarm': tone(880, 660, 0.35, 0.25 * vol, 'square'); setTimeout(() => tone(880, 660, 0.35, 0.25 * vol, 'square'), 450); break;
    case 'cannon': noise(0.6, 500, 'lowpass', 1.1 * v, 1, 0.5); tone(120, 40, 0.3, 0.5 * v); break;
    case 'rocket': noise(0.7, 1400, 'bandpass', 0.4 * v, 0.6, 0.6); break;
    case 'artillery': noise(1, 300, 'lowpass', 1.3 * v, 1, 0.9); tone(90, 30, 0.5, 0.6 * v); break;
    case 'boomSmall': noise(0.8, 700, 'lowpass', 1.0 * v, 0.7, 0.7); break;
    case 'boom': noise(1.8, 380, 'lowpass', 1.6 * v, 0.7, 1.6); tone(70, 25, 0.9, 0.8 * v); break;
    case 'collapse': noise(3, 250, 'lowpass', 1.4 * v, 0.5, 2.8); noise(2.5, 1800, 'bandpass', 0.25 * v, 0.5, 2.2); break;
    case 'scream': if (G.opts.gore && Math.random() < 0.5) tone(700 + Math.random() * 300, 300, 0.45, 0.12 * v, 'sawtooth'); break;
    case 'ready': tone(660, 880, 0.15, 0.2 * vol); break;
    case 'done': tone(520, 780, 0.2, 0.2 * vol); setTimeout(() => tone(780, 1040, 0.2, 0.2 * vol), 120); break;
    case 'click': tone(900, 600, 0.05, 0.12 * vol, 'square'); break;
    case 'error': tone(200, 150, 0.2, 0.2 * vol, 'square'); break;
  }
}
// sons d'interface : pas d'atténuation
export function ui(name) { if (!ctx) return; const c = G.camTarget; sfx(name, c?.x || 0, c?.z || 0, 1); }
