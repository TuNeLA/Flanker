// Mog 1v1 web app: router (#/, #/solo, #/duo, #/badges), Home, Badges, boot.
import { h, btn, bar, pops } from './ui.js';
import { t, arr, LANG } from './i18n.js';
import { Tn } from './tokens.js';
import * as Lines from './lines.js';
import * as Audio from './audio.js';
import * as Engine from './engine.js';
import { Players, persist } from './players.js';
import { openTopList } from './sheets.js';
import { openGame } from './game.js';
import { progressStore } from './app-state.js';
import { BADGES, DAILY_XP } from './progress.js';

export const VERSION = '1.0.0-web';
const root = document.getElementById('app');
let closeScreen = null;

document.documentElement.lang = LANG;
document.title = t('app_name');

// iOS: sound needs a tap first. Unlock on the first touch anywhere.
const unlockOnce = () => { Audio.unlock(); Audio.preload(); window.removeEventListener('pointerdown', unlockOnce, true); };
window.addEventListener('pointerdown', unlockOnce, true);

// ---------------------------------------------------------------- router
function route() {
  closeScreen?.();
  closeScreen = null;
  const r = location.hash.replace(/^#\/?/, '');
  if (r === 'solo' || r === 'duo') closeScreen = openGame(root, r, () => go(''));
  else if (r === 'badges') renderBadges();
  else renderHome();
  window.scrollTo(0, 0);
}

export function go(r) {
  const target = '#/' + r;
  if (location.hash === target || (!r && (location.hash === '' || location.hash === '#/'))) route();
  else location.hash = target;
}
window.addEventListener('hashchange', route);

// ---------------------------------------------------------------- home
const isIos = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

function dailyCard(onTap) {
  const st = progressStore().daily();
  const streak = progressStore().streak();
  const card = h('button', { type: 'button', class: 'card daily', onclick: onTap },
    h('div', { class: 'row center-v' },
      h('span', { class: 'card-title grow' }, t('x_daily_title')),
      h('span', { class: 'bold small', style: { color: streak > 0 ? Tn.G1 : Tn.MUTED } }, streak > 0 ? t('x_streak_short', streak) : t('x_streak_none'))),
    h('div', { class: 'daily-name', style: { color: st.done ? Tn.GOOD : Tn.TEXT } }, arr('x_daily_names')[st.daily.ordinal]),
    h('div', { class: 'bar brand' }, h('div', { class: 'bar-fill', style: { width: `${Math.max(2, (st.progress / st.daily.target) * 100)}%` } })),
    h('div', { class: 'muted small' }, st.done ? t('x_daily_complete') : t('x_daily_progress', st.progress, st.daily.target, DAILY_XP)));
  return card;
}

function renderHome() {
  const tagline = h('p', { class: 'tagline' }, Lines.get('HOME_TAGLINE'));
  const a2hsKey = 'mog.a2hs.dismissed';
  const showA2hs = isIos() && !standalone() && !localStorage.getItem(a2hsKey);
  const a2hs = showA2hs ? h('div', { class: 'card a2hs' },
    h('div', { class: 'card-title' }, t('w_a2hs_title')),
    h('p', { class: 'muted small' }, t('w_a2hs_sub')),
    h('div', { class: 'share-icon', 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M12 3v12M7 8l5-5 5 5" fill="none" stroke="#61A1F1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" fill="none" stroke="#61A1F1" stroke-width="2" stroke-linecap="round"/></svg>' }),
    btn(t('w_dismiss'), 'chip', () => { localStorage.setItem(a2hsKey, '1'); a2hs.remove(); })) : null;
  const soundBtn = btn('', 'outline', () => { Audio.setEnabled(!Audio.enabled()); updSound(); });
  const updSound = () => {
    soundBtn.textContent = t(Audio.enabled() ? 'x_sound_on' : 'x_sound_off');
    soundBtn.setAttribute('aria-label', t('x_sound_toggle') + ': ' + soundBtn.textContent);
  };
  updSound();
  const duo = h('button', { type: 'button', class: 'hero', onclick: () => { Audio.unlock(); go('duo'); } },
    h('span', { class: 'hero-title' }, t('ol_duo')),
    h('span', { class: 'hero-sub' }, t('ol_offline_section_sub')));
  const screen = h('div', { class: 'home' },
    h('header', { class: 'home-head' },
      h('div', { class: 'logo', 'aria-hidden': 'true', html: crownSvg(40) }),
      h('h1', { class: 'title' }, t('app_name'))),
    tagline,
    a2hs,
    dailyCard(() => go('badges')),
    duo,
    btn(t('ol_solo'), 'outline', () => { Audio.unlock(); go('solo'); }, { class: 'btn btn-outline big wide' }),
    h('div', { class: 'row gap' },
      btn(t('top_list'), 'outline', () => openTopList(new Players())),
      btn(t('x_badges'), 'outline', () => go('badges'))),
    h('div', { class: 'card online' },
      h('div', { class: 'row center-v' }, h('span', { class: 'dot-soon' }), h('span', { class: 'card-title' }, t('w_online_title'))),
      h('p', { class: 'muted small' }, t('w_online_sub'))),
    h('div', { class: 'row gap' }, soundBtn),
    h('p', { class: 'subtle small center' }, `Mog 1v1 · TuNeLA · v${VERSION}`));
  root.replaceChildren(screen);
  // Rotating funny tagline (fade every 4.5 s).
  const timer = setInterval(() => {
    if (!tagline.isConnected) { clearInterval(timer); return; }
    tagline.classList.add('fade');
    setTimeout(() => { tagline.textContent = Lines.get('HOME_TAGLINE'); tagline.classList.remove('fade'); }, 200);
  }, 4500);
  closeScreen = () => clearInterval(timer);
  // Warm up the face AI in the background (models + wasm are cached after the first time).
  setTimeout(() => Engine.loadFace().catch(() => Engine.resetEngines()), 600);
}

export function crownSvg(size) {
  return `<svg viewBox="0 0 108 108" width="${size}" height="${size}"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="#FF8A1F"/><stop offset=".5" stop-color="#FF6450"/><stop offset="1" stop-color="#FF3D81"/></linearGradient></defs>
<rect width="108" height="108" rx="26" fill="url(#lg)"/><path fill="#fff" d="M33,68 L31,42 L43,52 L54,34 L65,52 L77,42 L75,68 Z"/>
<path fill="#fff" d="M33,72 L75,72 L75,77 Q75,78 74,78 L34,78 Q33,78 33,77 Z"/><circle cx="54" cy="52" r="4" fill="#FF6450"/></svg>`;
}

// ---------------------------------------------------------------- badges
function renderBadges() {
  const store = progressStore();
  const st = store.stats();
  const streak = store.streak();
  const have = new Set(store.badges());
  const names = arr('x_badge_names'), desc = arr('x_badge_desc');
  const stat = (v, label, color) => h('div', { class: 'card stat' }, h('div', { class: 'stat-v', style: { color } }, String(v)), h('div', { class: 'muted small' }, label));
  const grid = h('div', { class: 'badge-grid' });
  BADGES.forEach((b, i) => {
    const on = have.has(b);
    grid.append(h('div', { class: `card badge ${on ? 'on' : 'off'}`, 'aria-label': names[i] + (on ? '' : '. ' + t('x_locked')) },
      h('div', { class: 'badge-icon', html: crownSvg(28) }),
      h('div', { class: 'bold' }, names[i]),
      h('div', { class: 'muted small' }, desc[i] + (on ? '' : ' · ' + t('x_locked')))));
  });
  const screen = h('div', { class: 'home' },
    h('header', { class: 'bar-head' }, btn('‹ ' + t('w_back'), 'chip', () => go('')), h('h1', { class: 'title small-title' }, t('x_badges'))),
    h('div', { class: 'row gap' },
      stat(streak, t('x_streak_label'), Tn.G1), stat(st.bestStreak, t('x_best_streak'), Tn.TEXT), stat(store.xp(), t('x_local_xp'), Tn.PRIMARY)),
    dailyCard(null),
    h('h2', { class: 'h2' }, t('x_badges_count', have.size, BADGES.length)),
    grid,
    h('p', { class: 'subtle small' }, t('x_badges_note')));
  root.replaceChildren(screen);
}

// ---------------------------------------------------------------- boot
persist();
const swOk = location.protocol === 'https:' || new URLSearchParams(location.search).has('sw');
if ('serviceWorker' in navigator && swOk) {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('[mog] sw', e));
}
document.fonts?.load?.('800 20px Bricolage');
document.fonts?.load?.('700 16px Figtree');
route();
export { pops, bar };
