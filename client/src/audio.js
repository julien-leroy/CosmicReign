// ===== Son : musiques d'ambiance et bruitages =====
// Musiques (client/public/audio) : galaxie sur la carte, colonie sur une planète, combat dès qu'une bataille éclate
// ou qu'une attaque approche. Fondu enchaîné entre les pistes, boucle continue.
// Bruitages : synthétisés à la volée (Web Audio), aucun fichier à charger. Ils remplacent en attendant de vrais sons.
// Les navigateurs n'autorisent le son qu'après une première action du joueur : tout démarre au premier toucher ou clic.
import {SET, saveSettings} from './settings.js';

const TRACKS = {galaxy: 'audio/music-galaxy.mp3', planet: 'audio/music-planet.mp3', combat: 'audio/music-combat.mp3'};
const FADE = 2.2; // secondes de fondu enchaîné
let ctx = null, master = null, sfxBus = null, started = false;
const music = {want: 'galaxy', cur: null, els: {}, combatUntil: 0};

let live = {}; // réglage en cours de glissement, enregistré au lâcher
export const vol = () => ({music: live.musicVol ?? SET.musicVol ?? .55, sfx: live.sfxVol ?? SET.sfxVol ?? .7, mute: !!SET.mute});
export function previewVolume(patch) { Object.assign(live, patch); applyVolumes(); }
export function setVolume(patch) {
  live = {}; saveSettings(patch); applyVolumes();
}
function applyVolumes() {
  const v = vol();
  if (sfxBus) sfxBus.gain.value = v.mute ? 0 : v.sfx;
  for (const [k, el] of Object.entries(music.els)) el._target = (k === music.cur && !v.mute ? v.music : 0);
}

function start() {
  if (started) return; started = true;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 4; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
  } catch (e) { ctx = null; }
  applyVolumes(); setMusic(music.want, true);
  requestAnimationFrame(tick);
}
if (typeof window !== 'undefined') {
  const go = () => { start(); if (ctx && ctx.state === 'suspended') ctx.resume(); };
  addEventListener('pointerdown', go, {capture: true}); addEventListener('keydown', go, {capture: true});
  document.addEventListener('visibilitychange', () => {
    // onglet caché : on coupe la musique pour ne pas jouer dans le vide
    for (const el of Object.values(music.els)) { if (document.hidden) el.pause(); else if (el._target > 0 || el.volume > 0) el.play().catch(() => {}); }
  });
}

function trackEl(k) {
  let el = music.els[k]; if (el) return el;
  el = new Audio(TRACKS[k]); el.loop = true; el.preload = 'auto'; el.volume = 0; el._target = 0; music.els[k] = el; return el;
}
// choix de l'ambiance : 'galaxy' ou 'planet' ; le combat passe devant tant qu'il dure
export function setMusic(k, force) {
  music.want = k; if (!started) return;
  const next = performance.now() < music.combatUntil ? 'combat' : k;
  if (next === music.cur && !force) return;
  music.cur = next; const el = trackEl(next);
  if (el.paused && !document.hidden) el.play().catch(() => {});
  applyVolumes();
}
// une bataille ou une menace : musique de combat pendant un moment
export function combat(sec = 75) {
  music.combatUntil = Math.max(music.combatUntil, performance.now() + sec * 1000); setMusic(music.want);
}
let lastT = 0;
function tick(t) {
  const dt = Math.min(.1, (t - (lastT || t)) / 1000); lastT = t;
  if (music.cur === 'combat' && t > music.combatUntil) setMusic(music.want);
  for (const el of Object.values(music.els)) {
    const d = el._target - el.volume, step = dt / FADE;
    if (Math.abs(d) > .001) el.volume = Math.max(0, Math.min(1, el.volume + Math.sign(d) * Math.min(Math.abs(d), step)));
    if (el.volume <= .001 && el._target === 0 && !el.paused) el.pause();
  }
  requestAnimationFrame(tick);
}

// ---------- bruitages synthétisés ----------
const now = () => ctx.currentTime;
function env(g, t0, a, d, peak = 1) { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(.0001, t0 + a + d); }
function tone(type, f0, f1, dur, peak = .3, at = 0, dest = sfxBus) {
  const t0 = now() + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t0); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  env(g, t0, Math.min(.01, dur * .2), dur, peak); o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + .05);
}
let noiseBuf = null;
function noise(dur, peak, f0, f1, q = 1, at = 0, type = 'bandpass') {
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t0 = now() + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
  env(g, t0, Math.min(.02, dur * .15), dur, peak); s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t0, Math.random()); s.stop(t0 + dur + .05);
}
const SFX = {
  click: () => tone('sine', 1500, 1100, .05, .12),
  open: () => { noise(.22, .12, 600, 2400, .8); tone('sine', 660, 990, .12, .08, .04); },
  close: () => { noise(.16, .08, 2000, 500, .8); },
  build: () => { tone('square', 140, 90, .12, .12); noise(.18, .14, 900, 300, 3, .05); tone('triangle', 220, 220, .08, .1, .16); },
  done: () => { tone('sine', 784, 784, .18, .2); tone('sine', 1175, 1175, .35, .18, .11); tone('sine', 2350, 2350, .25, .05, .11); },
  goal: () => { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .3, .18, i * .08)); tone('sine', 2093, 2093, .6, .06, .32); },
  coin: () => { tone('square', 1320, 1320, .06, .07); tone('square', 1760, 1760, .12, .07, .06); },
  mine: () => { noise(.09, .35, 3500, 1500, 2); tone('triangle', 1900 + Math.random() * 600, 1400, .18, .14); },
  message: () => { tone('sine', 880, 880, .14, .15); tone('sine', 1320, 1320, .22, .13, .1); },
  launch: () => { noise(1.2, .22, 200, 900, .7, 0, 'lowpass'); tone('sawtooth', 70, 140, 1, .06); },
  warpIn: () => { noise(.55, .3, 300, 5000, .6); tone('sawtooth', 110, 880, .5, .07); tone('sine', 60, 35, .6, .35, .2); },
  warpOut: () => { noise(.5, .25, 5000, 300, .6); tone('sine', 55, 40, .45, .3, .05); },
  alert: () => { for (let i = 0; i < 3; i++) { tone('square', 620, 620, .16, .1, i * .36); tone('square', 460, 460, .16, .1, i * .36 + .18); } },
  zone: () => { tone('sine', 1400, 1400, .5, .14); tone('sine', 1400, 1400, .5, .06, .45); tone('sine', 350, 300, .6, .08, .1); },
  war: () => { tone('sawtooth', 180, 120, .5, .1); tone('sawtooth', 120, 80, .7, .1, .2); },
  laser: () => { tone('sawtooth', 1800, 200, .18, .09); },
  boom: () => { noise(1.2, .5, 900, 60, .7, 0, 'lowpass'); tone('sine', 90, 30, .9, .4); },
  rage: () => { tone('sawtooth', 80, 320, .9, .12); noise(.9, .3, 200, 3000, .5); tone('sine', 50, 50, .4, .5, .8); },
  deny: () => { tone('square', 220, 180, .14, .08); }
};
let lastPlay = {};
export function sfx(k, gap = 40) {
  if (!ctx || !SFX[k] || vol().mute || vol().sfx <= 0) return;
  const t = performance.now(); if (t - (lastPlay[k] || 0) < gap) return; lastPlay[k] = t; // pas de mitraillage du même son
  try { SFX[k](); } catch (e) {}
}
if (typeof window !== 'undefined') window.__CRA = music; // pour les tests
