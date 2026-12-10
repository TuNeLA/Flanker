// Sounds with Web Audio (iOS: unlocked on the first tap). Songs fade out at the end (350 ms).
// Sound on/off is saved in localStorage.
import { byId } from './songs.js';

const KEY = 'mog.sound';
let ctx = null;
const buffers = new Map();
const loading = new Map();
let song = null; // {src, gain, timer}

export const enabled = () => localStorage.getItem(KEY) !== '0';
export function setEnabled(on) { localStorage.setItem(KEY, on ? '1' : '0'); if (!on) stopSong(); }

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  return ctx;
}

/** Call from a user gesture (tap). iOS needs this before any sound plays. */
export function unlock() {
  const c = ac();
  if (!c) return;
  if (c.state !== 'running') c.resume().catch(() => {});
  // Play one silent sample: the classic iOS unlock.
  try { const b = c.createBuffer(1, 1, 22050); const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); } catch (e) { /* ignore */ }
}

async function load(url) {
  if (buffers.has(url)) return buffers.get(url);
  if (loading.has(url)) return loading.get(url);
  const c = ac();
  if (!c) return null;
  const p = fetch(url).then((r) => r.arrayBuffer())
    .then((ab) => new Promise((res, rej) => c.decodeAudioData(ab, res, rej)))
    .then((buf) => { buffers.set(url, buf); return buf; })
    .catch((e) => { console.warn('[mog] audio', url, e); return null; })
    .finally(() => loading.delete(url));
  loading.set(url, p);
  return p;
}

export const SFX = { BOOM: 'audio/sfx/boom.mp3', HIT: 'audio/sfx/hit.mp3', WHOOSH: 'audio/sfx/whoosh.mp3', ROAR: 'audio/sfx/roar.mp3', LOSE: 'audio/sfx/lose.mp3' };

/** Decode the sound effects early (after the first tap). */
export function preload() { for (const u of Object.values(SFX)) load(u); }

export function sfx(url, volume = 1) {
  if (!enabled()) return;
  const c = ac();
  const buf = buffers.get(url);
  if (!c || !buf) { load(url); return; }
  const s = c.createBufferSource();
  s.buffer = buf;
  const g = c.createGain(); g.gain.value = volume;
  s.connect(g).connect(c.destination);
  s.start();
}

export function stopSong() {
  if (!song) return;
  const s = song; song = null;
  clearTimeout(s.timer);
  try { s.src.stop(); } catch (e) { /* ignore */ }
}

/** Plays song id from the start for at most maxMs (fade-out 350 ms). Stops any song that plays now. */
export async function playSong(id, maxMs = 6000) {
  stopSong();
  if (!enabled()) return;
  const c = ac();
  if (!c) return;
  const token = {};
  song = token;
  const buf = await load(byId(id).file);
  if (!buf || song !== token) return;
  const src = c.createBufferSource();
  src.buffer = buf;
  const gain = c.createGain();
  src.connect(gain).connect(c.destination);
  const dur = Math.max(0.3, Math.min(maxMs / 1000, buf.duration));
  const t0 = c.currentTime;
  gain.gain.setValueAtTime(1, t0);
  gain.gain.setValueAtTime(1, t0 + Math.max(0, dur - 0.35));
  gain.gain.linearRampToValueAtTime(0.0001, t0 + dur);
  src.start(t0);
  src.stop(t0 + dur + 0.05);
  token.src = src; token.gain = gain;
  token.timer = setTimeout(() => { if (song === token) song = null; }, dur * 1000 + 100);
}

/** Haptic tap where the device supports it (Android; iOS Safari has no vibrate API). */
export function buzz(ms = 15) { try { navigator.vibrate?.(ms); } catch (e) { /* ignore */ } }
