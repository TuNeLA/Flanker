// Face geometry scoring, v2. Exact port of Scoring.kt (pure, no DOM; runs in node tests).
// Landmarks are arrays of {x, y} in pixels of an upright image.

/** Band metrics. Order = Scoring.Metric (ordinal is the index). */
export const METRICS = [
  { name: 'SYMMETRY', lo: 100.0, hi: 100.0, zeroLo: 0.0, zeroHi: 100.0, weight: 0.22 },
  { name: 'CANTHAL_TILT', lo: 2.0, hi: 6.5, zeroLo: -2.0, zeroHi: 11.0, weight: 0.16 },
  { name: 'JAW', lo: 0.58, hi: 0.78, zeroLo: 0.42, zeroHi: 0.96, weight: 0.14 },
  { name: 'MIDFACE', lo: 0.27, hi: 0.34, zeroLo: 0.20, zeroHi: 0.43, weight: 0.12 },
  { name: 'CHEEKBONES', lo: 1.04, hi: 1.24, zeroLo: 0.86, zeroHi: 1.48, weight: 0.10 },
  { name: 'FWHR', lo: 1.85, hi: 2.10, zeroLo: 1.50, zeroHi: 2.50, weight: 0.10 },
  { name: 'EYE_SHAPE', lo: 0.22, hi: 0.30, zeroLo: 0.18, zeroHi: 0.43, weight: 0.08 },
  { name: 'EYE_SPACING', lo: 0.22, hi: 0.31, zeroLo: 0.15, zeroHi: 0.42, weight: 0.08 },
].map((m, i) => Object.freeze({ ...m, ordinal: i }));
export const Metric = Object.freeze(Object.fromEntries(METRICS.map((m) => [m.name, m])));

const SYM_PAIRS = [
  33, 263, 133, 362, 70, 300, 63, 293, 105, 334, 46, 276, 116, 345, 123, 352, 50, 280, 187, 411,
  132, 361, 174, 399, 150, 379, 172, 397, 136, 365, 171, 396, 148, 377, 176, 401, 58, 288,
];
const MOTION_POINTS = [1, 10, 152, 33, 263, 234, 454, 133, 362];

export const Status = Object.freeze({ PERFECT: 'PERFECT', WARNING: 'WARNING', LOST: 'LOST' });
export const Reason = Object.freeze({
  NO_FACE: 'NO_FACE', CENTER: 'CENTER', CLOSER: 'CLOSER', FARTHER: 'FARTHER',
  STRAIGHT: 'STRAIGHT', LEVEL: 'LEVEL', STILL: 'STILL',
});

// ---- pose / quality (lenient phone settings)
const IDEAL_YAW = 0.085, MAX_YAW = 0.24;
const IDEAL_PITCH = 0.10, MAX_PITCH = 0.30;
const IDEAL_ROLL = 9.0, MAX_ROLL = 36.0;
const IDEAL_CENTER = 0.10, MAX_CENTER = 0.30;
const MIN_BOX = 0.12, MAX_BOX = 0.85;
const IDEAL_MOTION = 0.026, MAX_MOTION = 0.10;
const PERFECT_CONF = 0.82, USABLE_CONF = 0.38;

const ramp = (v, a, b) => (v <= a ? 0.0 : v >= b ? 1.0 : (v - a) / (b - a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const toDeg = (r) => (r * 180) / Math.PI;

export function band(m, v) {
  if (!Number.isFinite(v)) return 0.0;
  if (m.name === 'SYMMETRY') return clamp(v / 10.0, 0.0, 10.0);
  if (v >= m.lo && v <= m.hi) return 10.0;
  if (v < m.lo) return clamp(((v - m.zeroLo) / (m.lo - m.zeroLo)) * 10, 0.0, 10.0);
  return clamp(((m.zeroHi - v) / (m.zeroHi - m.hi)) * 10, 0.0, 10.0);
}

/** Raw composite (0–10) to the shown score (1–10). Typical faces land at 4–7. */
export const display = (rawTimesQuality) => clamp((rawTimesQuality - 2.5) * 1.15, 1.0, 10.0);

function qualityMultiplier(conf) {
  if (conf >= PERFECT_CONF) return 1.0;
  if (conf >= USABLE_CONF) return 0.6 + ((conf - USABLE_CONF) / (PERFECT_CONF - USABLE_CONF)) * 0.4;
  return 0.2 + (0.4 * conf) / USABLE_CONF;
}

/**
 * Measure one face. Returns a frame
 * {values, scores, raw, overall, confidence, status, reasons:Set, usable} or null.
 */
export function measure(raw, imgW, imgH, prev = null, dtMs = 33) {
  if (!raw || raw.length < 468 || imgW <= 0 || imgH <= 0) return null;

  // ---------- quality
  const reasons = new Set();
  let conf = 1.0;
  let valid = true;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of raw) {
    if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y;
  }
  const cxN = (minX + maxX) / 2 / imgW - 0.5;
  const cyN = (minY + maxY) / 2 / imgH - 0.5;
  const center = Math.max(Math.abs(cxN), Math.abs(cyN));
  if (center > MAX_CENTER) { valid = false; reasons.add(Reason.CENTER); } else if (center > IDEAL_CENTER) reasons.add(Reason.CENTER);
  conf -= 0.18 * ramp(center, IDEAL_CENTER, MAX_CENTER);
  const box = Math.max(maxX - minX, maxY - minY) / imgH;
  if (box < MIN_BOX) { valid = false; reasons.add(Reason.CLOSER); conf -= 0.22; }
  if (box > MAX_BOX) { valid = false; reasons.add(Reason.FARTHER); conf -= 0.22; }

  const fwRaw = Math.abs(raw[454].x - raw[234].x);
  const fhRaw = Math.abs(raw[152].y - raw[10].y);
  if (fwRaw < 1e-3 || fhRaw < 1e-3) return null;
  const yaw = Math.abs((raw[1].x - (raw[234].x + raw[454].x) / 2) / fwRaw);
  if (yaw > MAX_YAW) { valid = false; reasons.add(Reason.STRAIGHT); } else if (yaw > IDEAL_YAW) reasons.add(Reason.STRAIGHT);
  conf -= 0.22 * ramp(yaw, IDEAL_YAW, MAX_YAW);
  const pitch = Math.abs((raw[1].y - raw[10].y) / fhRaw - 0.5);
  if (pitch > MAX_PITCH) { valid = false; reasons.add(Reason.STRAIGHT); } else if (pitch > IDEAL_PITCH) reasons.add(Reason.STRAIGHT);
  conf -= 0.22 * ramp(pitch, IDEAL_PITCH, MAX_PITCH);
  let roll = Math.abs(toDeg(Math.atan2(raw[263].y - raw[33].y, raw[263].x - raw[33].x)));
  if (roll > 90) roll = 180 - roll;
  if (roll > MAX_ROLL) { valid = false; reasons.add(Reason.LEVEL); } else if (roll > IDEAL_ROLL) reasons.add(Reason.LEVEL);
  conf -= 0.14 * ramp(roll, IDEAL_ROLL, MAX_ROLL);
  if (prev && prev.length >= 468) {
    let sum = 0.0;
    for (const i of MOTION_POINTS) sum += Math.hypot(raw[i].x - prev[i].x, raw[i].y - prev[i].y);
    const tickScale = dtMs > 33 ? Math.max(33.4 / dtMs, 0.25) : 1.0;
    const motion = (sum / MOTION_POINTS.length / imgH) * tickScale;
    if (motion > MAX_MOTION) { valid = false; reasons.add(Reason.STILL); } else if (motion > IDEAL_MOTION) reasons.add(Reason.STILL);
    conf -= 0.2 * ramp(motion, IDEAL_MOTION, MAX_MOTION);
  }
  conf = clamp(conf, 0.0, 1.0);
  let status;
  if (!valid || conf < USABLE_CONF) status = Status.LOST;
  else if (conf >= PERFECT_CONF && reasons.size === 0) status = Status.PERFECT;
  else status = Status.WARNING;

  // ---------- geometry (roll-corrected around the nose tip, axis 10 -> 152)
  const ang = Math.atan2(raw[152].y - raw[10].y, raw[152].x - raw[10].x) - Math.PI / 2;
  const c = Math.cos(-ang), s = Math.sin(-ang);
  const ox = raw[1].x, oy = raw[1].y;
  const n = raw.length;
  const px = new Float64Array(n), py = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const dx = raw[i].x - ox, dy = raw[i].y - oy;
    px[i] = ox + dx * c - dy * s;
    py[i] = oy + dx * s + dy * c;
  }
  const d = (a, b) => Math.hypot(px[a] - px[b], py[a] - py[b]);

  const fw = d(234, 454);
  const fh = d(10, 152);
  const v = new Array(METRICS.length).fill(0);

  // Symmetry 0–100: mirrored pairs vs. the eye midline and the face mid-height.
  const mx = (px[133] + px[362]) / 2;
  const my = (py[10] + py[152]) / 2;
  let r = 0.0;
  for (let k = 0; k < SYM_PAIRS.length; k += 2) {
    const a = SYM_PAIRS[k], b = SYM_PAIRS[k + 1];
    r += Math.abs(Math.abs(px[a] - mx) - Math.abs(px[b] - mx)) / fw + Math.abs(Math.abs(py[a] - my) - Math.abs(py[b] - my)) / fh;
  }
  v[0] = (1 - clamp(r / SYM_PAIRS.length / 0.09, 0.0, 1.0)) * 100;

  // Canthal tilt: how much higher each outer corner sits than the inner one (mirror-safe).
  const tilt = (outer, inner) => toDeg(Math.atan2(py[inner] - py[outer], Math.abs(px[outer] - px[inner])));
  v[1] = (tilt(33, 133) + tilt(263, 362)) / 2;

  const jawW = Math.max(d(172, 397), Math.max(d(150, 379), d(171, 396)));
  v[2] = jawW / fh;
  const eyeY = ((py[133] + py[33]) / 2 + (py[362] + py[263]) / 2) / 2;
  v[3] = Math.abs(py[0] - eyeY) / fh;
  v[4] = fw / Math.max(1e-6, jawW);
  const browY = (py[105] + py[334]) / 2;
  v[5] = fw / Math.max(1e-6, py[0] - browY);
  const ear = (d(159, 145) / Math.max(1e-6, d(33, 133)) + d(386, 374) / Math.max(1e-6, d(263, 362))) / 2;
  v[6] = Math.max(0.2, ear);
  v[7] = d(133, 362) / fw;

  const scores = METRICS.map((m, i) => band(m, v[i]));
  let rawScore = 0.0;
  for (let i = 0; i < METRICS.length; i++) rawScore += scores[i] * METRICS[i].weight;
  const overall = display(rawScore * qualityMultiplier(conf));
  return { values: v, scores, raw: rawScore, overall, confidence: conf, status, reasons, usable: status !== Status.LOST };
}

/** Score from a raw composite (no pose penalty). Used by tests. */
export const overallFromRaw = (raw) => display(raw);

const average = (a) => a.reduce((s, x) => s + x, 0) / a.length;

/**
 * Live score: rolling window of 24 samples, outlier guard (1.35 from the mean,
 * re-baseline after 5 in a row), 10 % trimmed mean. Max 10 samples per second.
 */
export class LiveScore {
  constructor() { this.reset(); }
  reset() { this.window = []; this.outlierRun = 0; this.lastSampleMs = -1; this.credit = 1.0; this.score = null; }
  /** Returns true when the sample was taken into the window. */
  push(value, nowMs) {
    if (!Number.isFinite(value)) return false;
    if (this.lastSampleMs >= 0) {
      if (nowMs - this.lastSampleMs > 2500) { this.window = []; this.score = null; this.outlierRun = 0; }
      this.credit = Math.min(2.0, this.credit + (10.0 * (nowMs - this.lastSampleMs)) / 1000.0);
    }
    this.lastSampleMs = nowMs;
    if (this.credit < 1.0) return false;
    this.credit -= 1.0;
    const v = clamp(value, 0.0, 10.0);
    if (this.window.length >= 4 && Math.abs(v - average(this.window)) > 1.35) {
      this.outlierRun++;
      if (this.outlierRun < 5) return false;
      this.window = []; this.outlierRun = 0;
    } else this.outlierRun = 0;
    this.window.push(v);
    if (this.window.length > 24) this.window.shift();
    this.score = trimmedMean(this.window);
    return true;
  }
}

export function trimmedMean(list) {
  if (list.length === 0) return 0.0;
  if (list.length < 5) return average(list);
  const s = [...list].sort((a, b) => a - b);
  const cut = Math.floor(0.1 * s.length);
  return average(s.slice(cut, s.length - cut));
}

/** Round result: mean of the best 30 % of live scores (find your angle, then hold it). */
export function roundScore(liveHistory) {
  if (liveHistory.length === 0) return 0.0;
  const s = [...liveHistory].sort((a, b) => b - a);
  const n = Math.max(1, Math.floor(s.length * 0.3));
  return average(s.slice(0, n));
}

function median(list) {
  const s = [...list].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 === 1 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

/** Median metric values and scores over many frames, for the breakdown. */
export function summarize(frames) {
  if (!frames.length) return null;
  const values = METRICS.map((_, i) => median(frames.map((f) => f.values[i])));
  const scores = METRICS.map((m, i) => band(m, values[i]));
  return { values, scores, frames: frames.length };
}

/** Best and worst metric. flawLow: true = value is too low. */
export function traits(values, scores) {
  const rank = (i) => {
    const m = METRICS[i];
    const half = (m.hi - m.lo) / 2;
    if (half <= 0) return scores[i];
    const mid = (m.lo + m.hi) / 2;
    return scores[i] - 0.01 * Math.min(Math.abs(values[i] - mid) / half, 1.0);
  };
  // Stable sort, descending (same as Kotlin sortedByDescending).
  const order = METRICS.map((_, i) => i).sort((a, b) => rank(b) - rank(a));
  const worst = order[order.length - 1];
  const m = METRICS[worst];
  return { dominant: METRICS[order[0]], flaw: m, flawLow: values[worst] <= (m.lo + m.hi) / 2 };
}

/** Looksmax tier slang from the score (1–10). */
export function tier(total) {
  if (total >= 8.5) return 'Chad';
  if (total >= 7.5) return 'Chadlite';
  if (total >= 6.5) return 'HTN';
  if (total >= 5.5) return 'MTN';
  if (total >= 4.5) return 'LTN';
  if (total >= 3.0) return 'Sub-5';
  return 'Sub-3';
}

/** 0 = draw, 1 = slight, 2 = mog, 3 = hard, 4 = total. */
export function marginLevel(diff) {
  const a = Math.abs(diff);
  if (a < 0.15) return 0;
  if (a < 0.5) return 1;
  if (a < 1.0) return 2;
  if (a < 1.8) return 3;
  return 4;
}

/** Elo update. Returns [newA, newB]. result: 1 = a wins, 0 = b wins, 0.5 = draw. */
export function elo(a, b, result, k = 32.0) {
  const ea = 1.0 / (1.0 + Math.pow(10.0, (b - a) / 400.0));
  return [a + k * (result - ea), b + k * (1 - result - (1 - ea))];
}

/** Face "signature" for suggesting who a face is: the metric values, scaled. */
export function signature(values) {
  return METRICS.map((m, i) => {
    const span = m.name === 'SYMMETRY' ? 30.0 : (m.zeroHi - m.zeroLo) / 2;
    return values[i] / span;
  });
}

export function distance(a, b) {
  let s = 0.0;
  for (let i = 0; i < a.length; i++) {
    if (METRICS[i].name === 'SYMMETRY') continue; // changes with pose, not identity
    const d = a[i] - b[i];
    s += d * d;
  }
  return Math.sqrt(s);
}
