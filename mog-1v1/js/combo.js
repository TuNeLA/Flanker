// Combo multiplier ("boom boom boom"). Exact port of Combo.kt.
// A move that lands within windowMs of the previous move raises the multiplier x1 → x2 → … → x5.

export const WINDOW_MS = 3000;
export const MAX_MULT = 5;
/** English tier names: 0 MOG, 1 HARD MOG, 2 ULTRA MOG, 3 MOG GOD, 4 ASCENDED. */
export const TIERS = ['MOG', 'HARD MOG', 'ULTRA MOG', 'MOG GOD', 'ASCENDED'];

/** Index into the combo tiers for a multiplier. */
export function comboTier(mult) {
  return Math.max(1, Math.min(MAX_MULT, mult)) - 1;
}

export class Combo {
  constructor(windowMs = WINDOW_MS, maxMult = MAX_MULT) {
    this.windowMs = windowMs;
    this.maxMult = maxMult;
    this.mult = 0;
    this.lastMs = 0;
  }

  /** A move lands now: returns the multiplier for this move. */
  land(nowMs) {
    this.mult = this.current(nowMs) > 0 ? Math.min(this.mult + 1, this.maxMult) : 1;
    this.lastMs = nowMs;
    return this.mult;
  }

  /** Live multiplier, or 0 when the chain timed out. */
  current(nowMs) {
    return this.mult > 0 && nowMs - this.lastMs <= this.windowMs ? this.mult : 0;
  }

  /** 1 → 0 while the chain window runs out (for the badge timer). */
  left(nowMs) {
    if (this.current(nowMs) === 0) return 0;
    return Math.max(0, Math.min(1, 1 - (nowMs - this.lastMs) / this.windowMs));
  }

  reset() { this.mult = 0; this.lastMs = 0; }
}
