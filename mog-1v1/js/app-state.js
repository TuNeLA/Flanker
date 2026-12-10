// App-wide state: the progress store and award texts.
import { ProgressStore, DAILY_XP, BADGES } from './progress.js';
import { t, arr } from './i18n.js';
import * as Lines from './lines.js';

let store = null;
export function progressStore() {
  if (!store) store = new ProgressStore(localStorage);
  return store;
}

/** Award objects from ProgressStore.recordBattle → pop texts {title, sub}. */
export function awardsToPops(awards) {
  return awards.map((a) => {
    if (a.kind === 'streak') return { title: t('x_streak_title', a.n), sub: Lines.get('STREAK', { n: String(a.n) }) };
    if (a.kind === 'daily') return { title: t('x_daily_done', DAILY_XP), sub: arr('x_daily_names')[a.daily.ordinal] };
    const i = BADGES.indexOf(a.badge);
    return { title: t('x_badge_unlocked'), sub: arr('x_badge_names')[i] || a.badge };
  });
}
