// Local progress: daily streak, daily challenge, badges.
// Rules = exact port of ProgressRules.kt (pure). Store = port of Progress.kt on a key-value storage
// (localStorage in the browser, a Map-backed object in tests). Days are epoch days in local time.

import { Move } from './moves.js';

// ---------------------------------------------------------------- streak

/** Streak after a battle on today, from the last battle day and the streak then. */
export function nextStreak(lastDay, count, today) {
  if (lastDay === today) return Math.max(count, 1);
  if (lastDay === today - 1) return count + 1;
  return 1;
}

/** Streak to show on today: still alive when the last battle was today or yesterday. */
export function currentStreak(lastDay, count, today) {
  return lastDay === today || lastDay === today - 1 ? count : 0;
}

// ---------------------------------------------------------------- daily challenge

/** Order = R.array.x_daily_names. */
export const DAILY = [
  { name: 'SQUINT_3', target: 3 },
  { name: 'COMBO_X3', target: 1 },
  { name: 'SHUSH_JAWLINE', target: 1 },
  { name: 'WIN_1V1', target: 1 },
  { name: 'SCORE_65', target: 1 },
  { name: 'BATTLES_3', target: 3 },
  { name: 'THINKER_2', target: 2 },
  { name: 'SIDE_PROFILE_2', target: 2 },
].map((d, i) => Object.freeze({ ...d, ordinal: i }));
export const Daily = Object.freeze(Object.fromEntries(DAILY.map((d) => [d.name, d])));

export const DAILY_XP = 50;

const floorMod = (a, n) => ((a % n) + n) % n;

/** The challenge of day. 5 and 8 have no common factor, so all 8 come once in every 8 days. */
export function dailyFor(day) {
  return DAILY[floorMod(day * 5 + 1, DAILY.length)];
}

export const Mode = Object.freeze({ SOLO: 'SOLO', DUO: 'DUO', ONLINE: 'ONLINE', RUN: 'RUN' });

/** One finished battle (only the phone owner's side). moves = list of Move objects. */
export const battle = (mode, won, score, moves, maxMult) => ({ mode, won, score, moves, maxMult });

const count = (list, m) => list.filter((x) => x === m).length;

/** Progress this battle adds to d. */
export function dailyGain(d, b) {
  switch (d.name) {
    case 'SQUINT_3': return count(b.moves, Move.HUNTER_SQUINT);
    case 'COMBO_X3': return b.maxMult >= 3 ? 1 : 0;
    case 'SHUSH_JAWLINE': return count(b.moves, Move.SHUSH_JAWLINE);
    case 'WIN_1V1': return b.won && (b.mode === Mode.DUO || b.mode === Mode.ONLINE) ? 1 : 0;
    case 'SCORE_65': return b.score >= 6.5 ? 1 : 0;
    case 'BATTLES_3': return 1;
    case 'THINKER_2': return count(b.moves, Move.THINKER);
    case 'SIDE_PROFILE_2': return count(b.moves, Move.SIDE_PROFILE);
    default: return 0;
  }
}

// ---------------------------------------------------------------- badges

/** Order = R.array.x_badge_names / x_badge_desc. */
export const BADGES = ['FIRST_WIN', 'COMBO_X5', 'SHUSH_JAWLINE', 'TEN_BATTLES', 'FIFTY_BATTLES', 'STREAK_7',
  'TOURNAMENT_TOP3', 'CHADLITE', 'ASCENDED', 'VOTES_100', 'SCORE_8', 'ALL_HAND_MOVES'];

export const HAND_MOVES = ['SHUSH', 'JAWLINE_TRACE', 'THINKER', 'SIDE_PROFILE'];
export const CHADLITE_MMR = 1200;
export const ASCENDED_MMR = 1700;

export const emptyStats = () => ({
  battles: 0, wins: 0, maxMult: 0, shushJawline: 0, bestStreak: 0,
  tournamentTop3: 0, peakMmr: 0, votes: 0, bestScore: 0.0, movesEver: [],
});

/** Set of badge names earned with these lifetime stats. */
export function badges(s) {
  const out = new Set();
  if (s.wins >= 1) out.add('FIRST_WIN');
  if (s.maxMult >= 5) out.add('COMBO_X5');
  if (s.shushJawline >= 1) out.add('SHUSH_JAWLINE');
  if (s.battles >= 10) out.add('TEN_BATTLES');
  if (s.battles >= 50) out.add('FIFTY_BATTLES');
  if (s.bestStreak >= 7) out.add('STREAK_7');
  if (s.tournamentTop3 >= 1) out.add('TOURNAMENT_TOP3');
  if (s.peakMmr >= CHADLITE_MMR) out.add('CHADLITE');
  if (s.peakMmr >= ASCENDED_MMR) out.add('ASCENDED');
  if (s.votes >= 100) out.add('VOTES_100');
  if (s.bestScore >= 8.0) out.add('SCORE_8');
  if (HAND_MOVES.every((m) => s.movesEver.includes(m))) out.add('ALL_HAND_MOVES');
  return out;
}

/** Stats after one battle. */
export function addBattle(s, b, streakNow) {
  const ever = new Set(s.movesEver);
  for (const m of b.moves) ever.add(m.name);
  return {
    ...s,
    battles: s.battles + 1,
    wins: s.wins + (b.won ? 1 : 0),
    maxMult: Math.max(s.maxMult, b.maxMult),
    shushJawline: s.shushJawline + count(b.moves, Move.SHUSH_JAWLINE),
    bestStreak: Math.max(s.bestStreak, streakNow),
    bestScore: Math.max(s.bestScore, b.score),
    movesEver: [...ever],
  };
}

// ---------------------------------------------------------------- store

/** Epoch day of a Date in local time (like LocalDate.now().toEpochDay()). */
export function epochDay(date = new Date()) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
}

const KEY = 'mog.progress';
const NO_DAY = -1e9;

/**
 * Progress on this device. kv = {getItem, setItem}. today = () => epoch day.
 * recordBattle returns awards: {kind:'streak', n} | {kind:'daily', daily} | {kind:'badge', badge}.
 */
export class ProgressStore {
  constructor(kv, today = () => epochDay()) { this.kv = kv; this.today = today; }

  load() {
    let o = null;
    try { o = JSON.parse(this.kv.getItem(KEY) || 'null'); } catch (e) { o = null; }
    return {
      stats: { ...emptyStats(), ...(o?.stats || {}) },
      streakDay: o?.streakDay ?? NO_DAY, streak: o?.streak ?? 0,
      dailyDay: o?.dailyDay ?? NO_DAY, dailyProg: o?.dailyProg ?? 0, dailyDone: o?.dailyDone ?? false,
      xp: o?.xp ?? 0, badges: o?.badges ?? [],
    };
  }

  save(st) { try { this.kv.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage full: ignore */ } }

  stats() { return this.load().stats; }
  xp() { return this.load().xp; }
  badges() { const have = new Set(this.load().badges); return BADGES.filter((b) => have.has(b)); }
  streak() { const st = this.load(); return currentStreak(st.streakDay, st.streak, this.today()); }

  daily() {
    const st = this.load();
    const day = this.today();
    const d = dailyFor(day);
    if (st.dailyDay !== day) return { daily: d, progress: 0, done: false };
    return { daily: d, progress: Math.min(st.dailyProg, d.target), done: st.dailyDone };
  }

  /** One finished battle / run. */
  recordBattle(b) {
    const st = this.load();
    const awards = [];
    const day = this.today();

    const lastDay = st.streakDay;
    const streak = nextStreak(lastDay, st.streak, day);
    st.streakDay = day; st.streak = streak;
    if (lastDay !== day && streak >= 2) awards.push({ kind: 'streak', n: streak });

    const d = dailyFor(day);
    const sameDay = st.dailyDay === day;
    let prog = sameDay ? st.dailyProg : 0;
    let done = sameDay && st.dailyDone;
    if (!done) {
      prog = Math.min(prog + dailyGain(d, b), d.target);
      if (prog >= d.target) {
        done = true;
        st.xp += DAILY_XP;
        awards.push({ kind: 'daily', daily: d });
      }
    }
    st.dailyDay = day; st.dailyProg = prog; st.dailyDone = done;

    st.stats = addBattle(st.stats, b, streak);
    const have = new Set(st.badges);
    for (const bd of badges(st.stats)) {
      if (!have.has(bd)) { have.add(bd); awards.push({ kind: 'badge', badge: bd }); }
    }
    st.badges = [...have];
    this.save(st);
    return awards;
  }
}
