// Mog moves: bonus points for face expressions, hand moves and head moves. Exact port of Moves.kt.
//
// Face moves come from MediaPipe blendshapes, measured against the person's own neutral
// baseline (learned before the battle, or in the first second). A big smile also raises
// "squint" and "brow down", so those moves need no smile.
// Hand moves use MediaPipe hand landmarks (21 points, same pixel space as the face points).
// Head moves use the yaw from the face landmarks.
// Combo: each move that lands within 3 s of the previous one raises the multiplier x1 → x5.

import { Combo } from './combo.js';

const M = (name, bonus, holdMs) => ({ name, bonus, holdMs });
/** Order = Moves.Move (string arrays use the ordinal). */
export const MOVES = [
  M('HUNTER_SQUINT', 0.20, 600),
  M('LOW_BROWS', 0.15, 600),
  M('SMIRK', 0.15, 600),
  M('JAW_CLENCH', 0.15, 600),
  M('PSL_STARE', 0.10, 1500),
  M('COMBO', 0.10, 0),
  M('JESTER', -0.10, 400),
  M('SHUSH', 0.15, 500),
  M('JAWLINE_TRACE', 0.25, 0),
  M('THINKER', 0.15, 800),
  M('SIDE_PROFILE', 0.15, 0),
  M('SHUSH_JAWLINE', 0.15, 0),
].map((m, i) => Object.freeze({
  ...m,
  ordinal: i,
  positive: m.bonus > 0,
  /** Extra bonus that comes together with another move: does not step the multiplier. */
  extra: m.name === 'COMBO' || m.name === 'SHUSH_JAWLINE',
  isHand: ['SHUSH', 'JAWLINE_TRACE', 'THINKER', 'SHUSH_JAWLINE'].includes(m.name),
}));
export const Move = Object.freeze(Object.fromEntries(MOVES.map((m) => [m.name, m])));

/** Max total positive bonus (after multipliers). */
export const MAX_BONUS = 1.5;

// ---- thresholds (tune on real phones)
export const SHUSH_DIST = 0.25;      // index tip to lips centre, × face width
export const SHUSH_MARGIN = 0.04;    // other fingertips must be this much further away
export const TRACE_DIST = 0.15;      // index tip to jaw contour, × face width
export const TRACE_POINTS = 4;       // jaw points touched in order
export const TRACE_MS = 2000;
export const TRACE_GAP_MS = 600;     // contact lost longer than this = new trace
export const THINKER_DIST = 0.30;    // hand point below the chin, × face width
export const YAW_OUT = 0.18;
export const YAW_BACK = 0.08;
export const PROFILE_MS = 2500;
export const CHAIN_MS = 4000;        // SHUSH → JAWLINE chain window

/** Jaw contour from the chin to the left/right ear (MediaPipe face mesh indices). */
export const JAW_A = [152, 148, 176, 149, 150, 136, 172, 58, 132];
export const JAW_B = [152, 377, 400, 378, 379, 365, 397, 288, 361];

/** One hand: {pts: 21 points, isRight}. */
export const hand = (pts, isRight = true) => ({ pts, isRight });

/** The blendshapes we use (averaged left/right). */
export function blend(squint, blink, browDown, browInnerUp, smileL, smileR, press, jawOpen, eyeWide) {
  return { squint, blink, browDown, browInnerUp, smileL, smileR, press, jawOpen, eyeWide, smile: (smileL + smileR) / 2 };
}

/** Blend from a MediaPipe category map {name: score}. */
export function blendFrom(m) {
  const g = (k) => m[k] ?? 0;
  return blend(
    (g('eyeSquintLeft') + g('eyeSquintRight')) / 2,
    (g('eyeBlinkLeft') + g('eyeBlinkRight')) / 2,
    (g('browDownLeft') + g('browDownRight')) / 2,
    g('browInnerUp'),
    g('mouthSmileLeft'), g('mouthSmileRight'),
    (g('mouthPressLeft') + g('mouthPressRight')) / 2,
    g('jawOpen'),
    (g('eyeWideLeft') + g('eyeWideRight')) / 2,
  );
}

// ---- geometry (pure)
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const faceWidth = (f) => dist(f[234], f[454]);

/** Signed yaw from the landmarks (0 = straight). Same formula as scoring, with sign. */
export function yaw(f) {
  if (f.length < 468) return null;
  const fw = f[454].x - f[234].x;
  if (Math.abs(fw) < 1e-3) return null;
  return (f[1].x - (f[234].x + f[454].x) / 2) / Math.abs(fw);
}

export function isShush(f, hands) {
  const fw = faceWidth(f);
  if (fw < 1.0) return false;
  const lips = { x: (f[13].x + f[14].x) / 2, y: (f[13].y + f[14].y) / 2 };
  return hands.some((h) => {
    if (h.pts.length < 21) return false;
    const d8 = dist(h.pts[8], lips);
    return d8 < SHUSH_DIST * fw && [12, 16, 20].every((i) => dist(h.pts[i], lips) > d8 + SHUSH_MARGIN * fw);
  });
}

export function isThinker(f, hands) {
  const fw = faceWidth(f);
  if (fw < 1.0) return false;
  const chin = f[152];
  const left = Math.min(f[234].x, f[454].x);
  const right = Math.max(f[234].x, f[454].x);
  return hands.some((h) => {
    if (h.pts.length < 21) return false;
    let cx = 0, cy = 0;
    for (const p of h.pts) { cx += p.x; cy += p.y; }
    cx /= h.pts.length; cy /= h.pts.length;
    return cx >= left && cx <= right && cy > chin.y &&
      h.pts.some((p) => p.y >= chin.y - 0.05 * fw && p.y - chin.y <= THINKER_DIST * fw && Math.abs(p.x - chin.x) < 0.45 * fw);
  });
}

/**
 * Position (0 = chin … size-1 = ear) of the nearest point on the jaw contour to tip,
 * or null when the tip is further than TRACE_DIST × face width.
 */
export function jawPos(f, contour, tip) {
  const fw = faceWidth(f);
  if (fw < 1.0) return null;
  let best = Number.MAX_VALUE;
  let pos = 0.0;
  for (let i = 0; i < contour.length - 1; i++) {
    const a = f[contour[i]], b = f[contour[i + 1]];
    const vx = b.x - a.x, vy = b.y - a.y;
    const len2 = vx * vx + vy * vy;
    const t = len2 < 1e-9 ? 0.0 : Math.max(0, Math.min(1, ((tip.x - a.x) * vx + (tip.y - a.y) * vy) / len2));
    const d = Math.hypot(a.x + vx * t - tip.x, a.y + vy * t - tip.y);
    if (d < best) { best = d; pos = i + t; }
  }
  return best <= TRACE_DIST * fw ? pos : null;
}

const NONE = -Number.MAX_SAFE_INTEGER;

/** Finger trace along one jaw side: touched points must go in one direction. */
export class TraceRun {
  constructor() { this.clear(); }
  clear() { this.idx = []; this.ts = []; this.lastTouch = NONE; }
  /** Feed one touch; returns true when TRACE_POINTS points were touched in order within TRACE_MS. */
  touch(i, nowMs) {
    if (this.lastTouch !== NONE && nowMs - this.lastTouch > TRACE_GAP_MS) { this.idx = []; this.ts = []; }
    this.lastTouch = nowMs;
    if (this.idx.length === 0 || this.idx[this.idx.length - 1] !== i) { this.idx.push(i); this.ts.push(nowMs); }
    while (this.ts.length && nowMs - this.ts[0] > TRACE_MS) { this.idx.shift(); this.ts.shift(); }
    const idx = this.idx;
    if (idx.length < 3) return false;
    // Longest monotonic tail.
    let k = idx.length - 1;
    const dir = Math.sign(idx[k] - idx[k - 1]);
    while (k > 0 && Math.sign(idx[k] - idx[k - 1]) === dir) k--;
    const entries = idx.length - k;
    const span = Math.abs(idx[idx.length - 1] - idx[k]) + 1;
    return entries >= 3 && span >= TRACE_POINTS;
  }
}

const FACE_MOVES = [Move.HUNTER_SQUINT, Move.LOW_BROWS, Move.SMIRK, Move.JAW_CLENCH, Move.PSL_STARE, Move.JESTER];
// Kotlin Math.round(double) = floor(x + 0.5)
const kround = (x) => Math.floor(x + 0.5);

export class Tracker {
  constructor() {
    // Neutral baseline (slow average of relaxed frames).
    this.bSquint = 0; this.bBrow = 0; this.bPress = 0; this.baseN = 0;
    // Smoothed current values.
    this.sSquint = 0; this.sBrow = 0; this.sPress = 0; this.sSmileL = 0; this.sSmileR = 0; this.sJaw = 0;
    this.sBlink = 0; this.sWide = 0; this.smoothN = 0;
    this.active = false; this.locked = false; this.startMs = 0; this.warmup = false;
    this.holdStart = new Map();
    this.turnEarned = new Set();
    this.traceA = new TraceRun(); this.traceB = new TraceRun();
    this.lastShushMs = -1; this.turnedFrames = 0; this.lastTurnedMs = -1;
    this.comboC = new Combo();
    /** All moves earned in this battle (any turn), in order. */
    this.earned = new Set();
    /** Every landed move with its multiplier and points, in order. */
    this.hits = [];
    /** Turn counter (1 = first turn of the battle). */
    this.turn = 0;
  }

  /** Full reset (new person in front of the camera). */
  reset() { this.baseN = 0; this.smoothN = 0; this.resetRound(); }

  /** New battle; keeps the learned neutral face. */
  resetRound() {
    this.active = false; this.locked = false; this.warmup = false;
    this.holdStart.clear(); this.turnEarned.clear(); this.earned.clear(); this.hits = [];
    this.traceA.clear(); this.traceB.clear(); this.lastShushMs = -1; this.turnedFrames = 0; this.lastTurnedMs = -1;
    this.comboC.reset(); this.turn = 0;
  }

  smooth(b) {
    const a = this.smoothN === 0 ? 1.0 : 0.5;
    this.sSquint += a * (b.squint - this.sSquint); this.sBrow += a * (b.browDown - this.sBrow); this.sPress += a * (b.press - this.sPress);
    this.sSmileL += a * (b.smileL - this.sSmileL); this.sSmileR += a * (b.smileR - this.sSmileR); this.sJaw += a * (b.jawOpen - this.sJaw);
    this.sBlink += a * (b.blink - this.sBlink); this.sWide += a * (b.eyeWide - this.sWide);
    this.smoothN++;
  }

  learnBase(b, alpha) {
    // Only relaxed frames teach the baseline.
    if (b.smile > 0.35 || b.jawOpen > 0.25 || b.blink > 0.6) return;
    const a = this.baseN === 0 ? 1.0 : alpha;
    this.bSquint += a * (b.squint - this.bSquint); this.bBrow += a * (b.browDown - this.bBrow); this.bPress += a * (b.press - this.bPress);
    this.baseN++;
  }

  /** Live frames outside a turn: learn the neutral face (only before the battle). */
  learn(b) {
    this.smooth(b);
    if (!this.active && !this.locked) this.learnBase(b, 0.08);
  }

  /** Start a one-window battle (solo scan): new battle + first turn. */
  start(nowMs) { this.resetRound(); this.startTurn(nowMs); }

  /** Start one turn: moves count again (each move once per turn), combo starts at x1. */
  startTurn(nowMs) {
    this.active = true;
    this.startMs = nowMs;
    this.warmup = this.baseN < 8;
    this.holdStart.clear(); this.turnEarned.clear();
    this.traceA.clear(); this.traceB.clear(); this.lastShushMs = -1; this.turnedFrames = 0; this.lastTurnedMs = -1;
    this.comboC.reset();
    this.turn++;
  }

  /** End the turn: moves stop counting; points so far are kept. */
  endTurn() { this.active = false; this.locked = true; this.holdStart.clear(); this.comboC.reset(); }

  get isActive() { return this.active; }

  /** Live multiplier (0 = no chain running). */
  combo(nowMs) { return this.active ? this.comboC.current(nowMs) : 0; }
  comboLeft(nowMs) { return this.active ? this.comboC.left(nowMs) : 0; }

  get bonus() {
    let pos = 0, neg = 0;
    for (const h of this.hits) { if (h.points > 0) pos += h.points; else if (h.points < 0) neg += h.points; }
    return Math.min(pos, MAX_BONUS) + neg;
  }

  /** Raw points (bonus × multiplier) of the given turn (default: the current one). */
  turnPoints(t = this.turn) {
    return this.hits.filter((h) => h.turn === t).reduce((s, h) => s + h.points, 0);
  }

  /** One battle frame with face expressions only. Returns the moves earned on this frame. */
  update(b, nowMs) { return this.updateFull(b, null, [], nowMs).map((h) => h.move); }

  /**
   * One battle frame with everything we know.
   * b: blend or null; face: landmarks (also for turned faces) or null; hands: same pixel space.
   * Returns the hits that landed on this frame (usually none).
   */
  updateFull(b, face, hands, nowMs) {
    if (b) this.smooth(b);
    if (!this.active) return [];
    const on = new Map();

    // ---- face moves (need the neutral baseline)
    let faceReady = !!b;
    if (b && this.warmup) {
      if (nowMs - this.startMs < 1000 || this.baseN < 8) { this.learnBase(b, 0.25); faceReady = false; } else this.warmup = false;
    }
    if (faceReady) {
      const smile = (this.sSmileL + this.sSmileR) / 2;
      const calm = smile < 0.35;
      on.set(Move.HUNTER_SQUINT, calm && this.sSquint - this.bSquint >= 0.18 && this.sBlink < 0.6);
      on.set(Move.LOW_BROWS, calm && this.sBrow - this.bBrow >= 0.20);
      on.set(Move.SMIRK, Math.max(this.sSmileL, this.sSmileR) >= 0.35 && Math.abs(this.sSmileL - this.sSmileR) >= 0.25 && this.sJaw < 0.25);
      on.set(Move.JAW_CLENCH, calm && this.sPress - this.bPress >= 0.20 && this.sJaw < 0.08);
      on.set(Move.PSL_STARE, smile < 0.12 && this.sJaw < 0.06 && this.sWide < 0.15 &&
        Math.abs(this.sSquint - this.bSquint) < 0.1 && Math.abs(this.sBrow - this.bBrow) < 0.1);
      on.set(Move.JESTER, smile > 0.6 && this.sJaw > 0.15);
    } else {
      for (const m of FACE_MOVES) this.holdStart.delete(m);
    }

    // ---- hand + head moves
    let traced = false;
    let profile = false;
    if (face && face.length >= 468) {
      const shush = isShush(face, hands);
      on.set(Move.SHUSH, shush);
      on.set(Move.THINKER, !shush && isThinker(face, hands));
      for (const h of hands) {
        if (h.pts.length < 21) continue;
        const tip = h.pts[8];
        const a = jawPos(face, JAW_A, tip);
        if (a !== null && this.traceA.touch(kround(a), nowMs)) traced = true;
        const bb = jawPos(face, JAW_B, tip);
        if (bb !== null && this.traceB.touch(kround(bb), nowMs)) traced = true;
      }
      const y = yaw(face);
      if (y !== null) {
        const a = Math.abs(y);
        if (a > YAW_OUT) { this.turnedFrames++; if (this.turnedFrames >= 2) this.lastTurnedMs = nowMs; } else this.turnedFrames = 0;
        if (a < YAW_BACK && this.lastTurnedMs >= 0 && nowMs - this.lastTurnedMs <= PROFILE_MS) { profile = true; this.lastTurnedMs = -1; }
      }
    } else {
      this.holdStart.delete(Move.SHUSH); this.holdStart.delete(Move.THINKER);
    }

    const got = [];
    const land = (m) => {
      this.turnEarned.add(m); this.earned.add(m);
      let mult, pts;
      if (!m.positive) { this.comboC.reset(); mult = 1; pts = m.bonus; }
      else if (m.extra) { mult = Math.max(1, this.comboC.current(nowMs)); pts = m.bonus * mult; }
      else { mult = this.comboC.land(nowMs); pts = m.bonus * mult; }
      const hit = { move: m, mult, points: pts, atMs: nowMs, turn: this.turn };
      this.hits.push(hit); got.push(hit);
    };

    for (const [m, isOn] of on) {
      if (this.turnEarned.has(m)) continue;
      if (!isOn) { this.holdStart.delete(m); continue; }
      if (!this.holdStart.has(m)) this.holdStart.set(m, nowMs);
      const t0 = this.holdStart.get(m);
      if (nowMs - t0 >= m.holdMs) {
        land(m);
        if (m === Move.SHUSH) this.lastShushMs = nowMs;
      }
    }
    if (traced && !this.turnEarned.has(Move.JAWLINE_TRACE)) {
      land(Move.JAWLINE_TRACE);
      if (this.lastShushMs >= 0 && nowMs - this.lastShushMs <= CHAIN_MS && !this.turnEarned.has(Move.SHUSH_JAWLINE)) land(Move.SHUSH_JAWLINE);
    }
    if (profile && !this.turnEarned.has(Move.SIDE_PROFILE)) land(Move.SIDE_PROFILE);
    if (!this.turnEarned.has(Move.COMBO) && [...this.turnEarned].filter((x) => x.positive && !x.extra).length >= 3) land(Move.COMBO);
    return got;
  }
}
