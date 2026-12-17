// Menu pause : reprendre, sauvegarder, charger, quitter.
import { G } from './state.js';
import { SLOTS, canStore, writeSlot, readSlot, slotInfo, downloadSave, readFile, requestLoad, snapshot } from './save.js';
import { setVolume } from './audio.js';

const $ = (id) => document.getElementById(id);
const fmtT = (s) => `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`;
const fmtD = (d) => new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const nameOf = (s) => s === 'auto' ? 'Sauvegarde automatique' : 'Emplacement ' + s;
let autoT = 0, gameGfx = null;

export function pauseOpen() { return $('pause').style.display === 'grid'; }
export function togglePause(on = !pauseOpen()) {
  if (G.over || !G.scene) return;
  G.paused = on; $('pause').style.display = on ? 'grid' : 'none';
  if (on) { show('main'); $('p-resume').focus(); }
}
function show(panel) {
  for (const p of ['main', 'save', 'load', 'set', 'sure']) $('p-' + p).hidden = p !== panel;
  $('p-msg').textContent = '';
  if (panel === 'save') fill($('p-save-list'), SLOTS.slice(1), 'save');
  if (panel === 'load') fill($('p-load-list'), SLOTS, 'load');
  if (panel === 'set') settings($('p-set-body'), true);
}
function fill(box, slots, mode) {
  box.textContent = '';
  if (!canStore()) { const p = document.createElement('p'); p.className = 'p-note'; p.textContent = 'Ce navigateur bloque les emplacements de sauvegarde ici. Utilise le fichier ci-dessous.'; box.appendChild(p); return; }
  for (const s of slots) {
    const info = slotInfo(s), b = document.createElement('button');
    b.className = 'slot'; b.disabled = mode === 'load' && !info;
    const t = document.createElement('b'); t.textContent = nameOf(s);
    const d = document.createElement('span'); d.textContent = info ? `${info.label} · ${fmtT(info.time)} de jeu · ${fmtD(info.date)}` : 'Vide';
    b.append(t, d);
    b.onclick = () => {
      if (mode === 'save') {
        const ok = writeSlot(s); fill(box, slots, mode);
        $('p-msg').textContent = ok ? `Partie sauvegardée dans « ${nameOf(s)} ».` : 'La sauvegarde a échoué (espace insuffisant ?). Utilise le fichier.';
      } else { const d = readSlot(s); if (d) requestLoad(d); }
    };
    box.appendChild(b);
  }
}
async function fromFile(input, msg) {
  const f = input.files[0]; input.value = ''; if (!f) return;
  try { requestLoad(await readFile(f)); } catch { msg.textContent = 'Ce fichier n\'est pas une sauvegarde Front Europa.'; }
}

export function initPauseMenu({ surrender }) {
  gameGfx = G.opts.gfx;
  $('p-resume').onclick = () => togglePause(false);
  $('p-go-save').onclick = () => show('save');
  $('p-go-load').onclick = () => show('load');
  $('p-go-set').onclick = () => show('set');
  $('p-giveup').onclick = () => show('sure');
  $('p-sure-yes').onclick = () => { togglePause(false); surrender(); };
  $('p-quit').onclick = () => { writeSlot('auto'); location.reload(); };
  for (const b of document.querySelectorAll('#pause .p-back')) b.onclick = () => show('main');
  $('p-dl').onclick = () => { downloadSave(); $('p-msg').textContent = 'Fichier de sauvegarde téléchargé.'; };
  $('p-file').onchange = () => fromFile($('p-file'), $('p-msg'));
  $('p-up').onclick = () => $('p-file').click();
}

// ---------- Réglages (gardés d'une partie à l'autre) ----------
const SKEY = 'front-europa-settings';
export function loadSettings() {
  try { const d = JSON.parse(localStorage.getItem(SKEY) || 'null'); if (d) for (const k of ['gfx', 'vol', 'gore']) if (d[k] !== undefined) G.opts[k] = d[k]; } catch {}
}
function saveSettings() { try { localStorage.setItem(SKEY, JSON.stringify({ gfx: G.opts.gfx, vol: G.opts.vol, gore: G.opts.gore })); } catch {} }
const GFX = [['low', 'Rapide'], ['std', 'Standard'], ['high', 'Élevés']];
function settings(box, inGame) {
  box.className = 'set';
  box.innerHTML = `<h4>Graphismes</h4><div class="row">${GFX.map(([v, n]) => `<button data-v="${v}">${n}</button>`).join('')}</div><p class="p-note" data-r="gfx"></p>
    <h4><label for="${inGame ? 'p' : 't'}-vol">Volume</label></h4><input type="range" id="${inGame ? 'p' : 't'}-vol" min="0" max="100" step="5">
    <h4>Contenu</h4><label><input type="checkbox" data-r="gore"> Sang et démembrement</label>`;
  const row = box.querySelector('.row'), note = box.querySelector('[data-r=gfx]'), vol = box.querySelector('input[type=range]'), gore = box.querySelector('[data-r=gore]');
  const sync = () => {
    row.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === G.opts.gfx));
    note.textContent = '';
    if (inGame && G.opts.gfx !== gameGfx) {
      note.textContent = 'Le changement de graphismes demande de recharger la partie. ';
      const b = document.createElement('button'); b.textContent = 'Appliquer maintenant'; b.onclick = () => requestLoad(snapshot()); note.appendChild(b);
    }
  };
  row.onclick = e => { const b = e.target.closest('button'); if (b) { G.opts.gfx = b.dataset.v; saveSettings(); sync(); } };
  vol.value = Math.round(G.opts.vol * 100); vol.oninput = () => { G.opts.vol = vol.value / 100; setVolume(G.opts.vol); saveSettings(); };
  gore.checked = G.opts.gore; gore.onchange = () => { G.opts.gore = gore.checked; saveSettings(); };
  sync();
}

export function autosave(dt) {
  autoT += dt;
  if (autoT > 180) { autoT = 0; if (writeSlot('auto')) G.log?.('Sauvegarde automatique.'); }
}

// Écran d'accueil : Jouer, Charger une partie, Réglages, Quitter
export function initMenuLoad() {
  const title = $('title'), setup = document.querySelector('#menu .box');
  const panel = (id) => { for (const p of ['t-main', 't-loadp', 't-setp', 't-bye']) $(p).hidden = p !== id; };
  $('t-play').onclick = () => { title.hidden = true; setup.hidden = false; };
  $('t-back-setup').onclick = () => { title.hidden = false; setup.hidden = true; };
  $('t-load').onclick = () => { panel('t-loadp'); fill($('m-load-list'), SLOTS, 'load'); };
  $('t-set').onclick = () => { panel('t-setp'); settings($('t-set-body'), false); };
  $('t-quit').onclick = () => { window.close(); panel('t-bye'); };
  for (const b of document.querySelectorAll('#title .t-back')) b.onclick = () => panel('t-main');
  $('m-file').onchange = () => fromFile($('m-file'), $('m-load-msg'));
  $('m-up').onclick = () => $('m-file').click();
}
