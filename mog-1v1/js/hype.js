// Funny text picks shared by the battles (Hype.kt, pure part).

import { comboTier } from './combo.js';
import { marginLevel } from './scoring.js';
import * as Lines from './lines.js';

/** Funny line category for a hand / head move, or null for face moves. */
export function moveCat(m) {
  switch (m.name) {
    case 'SHUSH': return 'MOVE_SHUSH';
    case 'JAWLINE_TRACE': case 'SHUSH_JAWLINE': return 'MOVE_JAWLINE';
    case 'THINKER': return 'MOVE_THINKER';
    case 'SIDE_PROFILE': return 'MOVE_SIDE_PROFILE';
    default: return null;
  }
}

/** COMBO_MOG … COMBO_ASCENDED for multiplier 1…5. */
export function comboCat(mult) {
  return ['COMBO_MOG', 'COMBO_HARD_MOG', 'COMBO_ULTRA_MOG', 'COMBO_MOG_GOD', 'COMBO_ASCENDED'][comboTier(mult)];
}

/** Result line category from my score minus theirs. */
export function resultCat(diff) {
  const level = marginLevel(diff);
  if (level === 0) return 'DRAW';
  if (diff > 0) return level >= 3 ? 'WIN_BIG' : 'WIN_SLIGHT';
  return level >= 3 ? 'LOSE_BIG' : 'LOSE_SLIGHT';
}

/** The funny line under a hit pop-up: the hand move line, else the combo tier line. */
export function hitLine(hits) {
  for (const h of hits) { const c = moveCat(h.move); if (c) return Lines.get(c); }
  const pos = hits.filter((h) => h.points > 0);
  if (!pos.length) return null;
  return Lines.get(comboCat(Math.max(...pos.map((h) => h.mult))));
}

/** Rec. 601 luma of r, g, b (0…255). */
export const luma = (r, g, b) => Math.floor((299 * r + 587 * g + 114 * b) / 1000);

/** "Very dark camera" threshold for the BAD_LIGHT hint. */
export const DARK_LUMA = 40;
