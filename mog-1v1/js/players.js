// Local players (port of Players.kt): list in localStorage, face photos (JPEG blobs) in IndexedDB.
// Stored only on this device.
import * as S from './scoring.js';
import { byId, DEFAULT } from './songs.js';

const KEY = 'mog.players';
const SOLO = 'mog.solo';

function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// ---- IndexedDB faces
let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open('mog1v1', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('faces');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}
async function idb(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction('faces', mode);
    const req = fn(tx.objectStore('faces'));
    tx.oncomplete = () => res(req?.result);
    tx.onerror = () => rej(tx.error);
  });
}

const urlCache = new Map();

export class Players {
  constructor() { this.all = []; this.load(); }

  load() {
    this.all = [];
    try {
      const arr = JSON.parse(localStorage.getItem(KEY) || '[]');
      for (const o of arr) {
        this.all.push({
          id: o.id, name: o.name, isMe: !!o.me, best: o.best ?? 0, last: o.last ?? 0, elo: o.elo ?? 1000,
          wins: o.w ?? 0, losses: o.l ?? 0, draws: o.d ?? 0, lastPlayed: o.t ?? 0, signature: o.sig || null,
          song: byId(o.song || DEFAULT).id, hasFace: !!o.face,
        });
      }
    } catch (e) {
      // Keep a copy of a broken list instead of losing it.
      try { localStorage.setItem(KEY + '.broken', localStorage.getItem(KEY) || ''); } catch (x) { /* ignore */ }
    }
  }

  save() {
    const arr = this.all.map((p) => ({
      id: p.id, name: p.name, me: p.isMe, best: p.best, last: p.last, elo: p.elo,
      w: p.wins, l: p.losses, d: p.draws, t: p.lastPlayed, song: p.song, sig: p.signature, face: p.hasFace,
    }));
    try { localStorage.setItem(KEY, JSON.stringify(arr)); } catch (e) { console.warn('[mog] save players', e); }
  }

  me() { return this.all.find((p) => p.isMe) || null; }
  matches(p) { return p.wins + p.losses + p.draws; }

  create(name, isMe) {
    if (isMe) this.all.forEach((p) => { p.isMe = false; });
    const p = { id: uuid(), name: (name || '').trim() || '?', isMe, best: 0, last: 0, elo: 1000, wins: 0, losses: 0, draws: 0,
      lastPlayed: 0, signature: null, song: DEFAULT, hasFace: false };
    this.all.push(p);
    return p;
  }

  delete(p) {
    this.all = this.all.filter((x) => x !== p);
    idb('readwrite', (s) => s.delete(p.id)).catch(() => {});
    urlCache.delete(p.id);
    this.save();
  }

  /** Object URL of the face photo, or null. */
  async faceUrl(p) {
    if (!p.hasFace) return null;
    if (urlCache.has(p.id)) return urlCache.get(p.id);
    try {
      const blob = await idb('readonly', (s) => s.get(p.id));
      if (!blob) return null;
      const u = URL.createObjectURL(blob);
      urlCache.set(p.id, u);
      return u;
    } catch (e) { return null; }
  }

  /** Save a face photo from a canvas (JPEG). */
  async saveFace(p, canvas) {
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.88));
    if (!blob) return;
    try {
      await idb('readwrite', (s) => s.put(blob, p.id));
      const old = urlCache.get(p.id); if (old) URL.revokeObjectURL(old);
      urlCache.delete(p.id);
      p.hasFace = true;
      this.save();
    } catch (e) { console.warn('[mog] save face', e); }
  }

  /** Players sorted by how close their face signature is to sig; null-signature players last. */
  suggestions(sig) {
    if (!sig) return [...this.all].sort((a, b) => b.lastPlayed - a.lastPlayed);
    const d = (p) => (p.signature ? S.distance(p.signature, sig) : Number.MAX_VALUE);
    return [...this.all].sort((a, b) => d(a) - d(b));
  }

  static mix(old, sig) {
    if (!sig) return old;
    if (!old || old.length !== sig.length) return [...sig];
    return sig.map((v, i) => old[i] * 0.7 + v * 0.3);
  }

  /** Solo training: update best/last and the face signature, no win/loss. */
  recordSolo(p, score, sig) {
    p.last = score;
    if (score > p.best) p.best = score;
    p.lastPlayed = Date.now();
    p.signature = Players.mix(p.signature, sig);
    this.save();
  }

  /** Update stats for one match. a = them, b = you. */
  record(a, scoreA, sigA, b, scoreB, sigB) {
    const diff = scoreB - scoreA;
    const result = S.marginLevel(diff) === 0 ? 0.5 : diff < 0 ? 1.0 : 0.0;
    const [ea, eb] = S.elo(a.elo, b.elo, result);
    a.elo = ea; b.elo = eb;
    if (result === 1) { a.wins++; b.losses++; } else if (result === 0) { a.losses++; b.wins++; } else { a.draws++; b.draws++; }
    for (const [p, s, sig] of [[a, scoreA, sigA], [b, scoreB, sigB]]) {
      p.last = s;
      if (s > p.best) p.best = s;
      p.lastPlayed = Date.now();
      p.signature = Players.mix(p.signature, sig);
    }
    this.save();
  }
}

// ---- solo history (last 30 scores)
export function soloHistory() {
  try { return JSON.parse(localStorage.getItem(SOLO) || '[]').filter((x) => Number.isFinite(x)); } catch (e) { return []; }
}
export function pushSolo(score) {
  const h = soloHistory();
  h.push(Math.round(score * 100) / 100);
  while (h.length > 30) h.shift();
  try { localStorage.setItem(SOLO, JSON.stringify(h)); } catch (e) { /* ignore */ }
}

/** Ask the browser to keep our storage (iOS evicts site data of unused websites). */
export function persist() { try { navigator.storage?.persist?.(); } catch (e) { /* ignore */ } }
