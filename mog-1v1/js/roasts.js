// Mog-slang lines for the solo report and the 1v1 verdict (Roasts.kt, EN + SV).
// Rule: bone smashing is only ever a joke with "don't". Real tips are angles, grooming, sleep and healthy living.

import { R } from './data/roasts.js';
import { isSv } from './i18n.js';

const pick = (list, rnd = Math.random) => list[Math.floor(rnd() * list.length)];
const L = (en, sv) => (isSv() ? R[sv] : R[en]);

export function headline(tier) {
  const m = L('TIER_EN', 'TIER_SV');
  return pick(m[tier] || [tier]);
}

/** Metric index = scoring METRICS ordinal. */
export const good = (i) => pick(L('GOOD_EN', 'GOOD_SV')[i]);
export const bad = (i, low) => pick((low ? L('LOW_EN', 'LOW_SV') : L('HIGH_EN', 'HIGH_SV'))[i]);
export const tip = (i, low) => (low ? L('TIP_LOW_EN', 'TIP_LOW_SV') : L('TIP_HIGH_EN', 'TIP_HIGH_SV'))[i];

/** 1v1 verdict line, level 0..4 (0 = draw). */
export function verdict(level, youWin) {
  if (level <= 0) return pick(L('DRAW_EN', 'DRAW_SV'));
  const i = Math.max(0, Math.min(3, level - 1));
  return pick((youWin ? L('WIN_EN', 'WIN_SV') : L('LOSE_EN', 'LOSE_SV'))[i]);
}

/** Move index = moves MOVES ordinal. */
export const move = (i) => pick(L('MOVE_EN', 'MOVE_SV')[i]);
export const noFlaws = () => (isSv() ? R.NO_FLAWS.sv : R.NO_FLAWS.en);
export const footer = () => (isSv() ? R.FOOTER.sv : R.FOOTER.en);
