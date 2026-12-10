// Texts: Android string resources (generated) + web-only strings. EN + SV.
// Language follows the browser: sv → Swedish, else English. "?lang=sv|en" overrides (testing).

import { STR } from './data/strings.js';

function detect() {
  try {
    const q = new URLSearchParams(globalThis.location?.search || '').get('lang');
    if (q === 'sv' || q === 'en') return q;
  } catch (e) { /* node */ }
  const langs = globalThis.navigator?.languages || [globalThis.navigator?.language || 'en'];
  return String(langs[0] || 'en').toLowerCase().startsWith('sv') ? 'sv' : 'en';
}

export let LANG = detect();
export const isSv = () => LANG === 'sv';
/** For tests. */
export function setLang(l) { LANG = l; }

/** Web-only strings (not in the Android app). */
const WEB = {
  en: {
    w_loading_ai: 'Loading the face AI…',
    w_loading_hint: 'First time takes a few seconds. Next time it is instant.',
    w_ai_failed: 'The face AI did not load. Check the internet and tap to try again.',
    w_tap_start: 'Tap to start the camera',
    w_camera_why_web: 'The app reads faces with the camera. Nothing is uploaded: everything stays on this phone.',
    w_camera_denied_ios: 'Camera blocked. On iPhone: Settings › Safari › Camera › Allow. Then reload this page.',
    w_camera_https: 'The camera needs a secure (https) link.',
    w_back: 'Back',
    w_online_title: 'Online coming soon',
    w_online_sub: 'Ranked 1v1, tournaments and votes come when the server is live. Until then: mog your friends on this phone.',
    w_a2hs_title: 'Add to Home Screen',
    w_a2hs_sub: 'Tap Share, then "Add to Home Screen". Mog 1v1 opens full screen like an app, faster, and keeps your top list safe.',
    w_dismiss: 'Got it',
    w_switching: 'Switching camera…',
    w_download: 'Image saved',
    w_one_cam_note: 'iPhone runs one camera at a time: the back camera scans them, the front camera scans you. Turn by turn.',
  },
  sv: {
    w_loading_ai: 'Laddar ansikts-AI:n…',
    w_loading_hint: 'Första gången tar några sekunder. Nästa gång går det direkt.',
    w_ai_failed: 'Ansikts-AI:n laddades inte. Kolla internet och tryck för att försöka igen.',
    w_tap_start: 'Tryck för att starta kameran',
    w_camera_why_web: 'Appen läser ansikten med kameran. Inget laddas upp: allt stannar på telefonen.',
    w_camera_denied_ios: 'Kameran är blockerad. På iPhone: Inställningar › Safari › Kamera › Tillåt. Ladda sedan om sidan.',
    w_camera_https: 'Kameran kräver en säker (https) länk.',
    w_back: 'Tillbaka',
    w_online_title: 'Online kommer snart',
    w_online_sub: 'Rankad 1v1, turneringar och röstning kommer när servern är live. Tills dess: mogga dina vänner på den här telefonen.',
    w_a2hs_title: 'Lägg till på hemskärmen',
    w_a2hs_sub: 'Tryck på Dela och sedan "Lägg till på hemskärmen". Mog 1v1 öppnas i helskärm som en app, snabbare, och topplistan sparas säkrare.',
    w_dismiss: 'Fattar',
    w_switching: 'Byter kamera…',
    w_download: 'Bilden sparad',
    w_one_cam_note: 'iPhone kör en kamera i taget: bakre kameran skannar dem, främre kameran skannar dig. Tur för tur.',
  },
};

function raw(key) {
  const l = LANG;
  return WEB[l]?.[key] ?? STR[l]?.[key] ?? WEB.en[key] ?? STR.en[key];
}

/** Android-style format: %1$s %2$d %1$.1f %s %d %% */
export function format(s, args) {
  let auto = 0;
  return s.replace(/%(?:(\d+)\$)?([-+]?)(\.\d+)?([sdf%])/g, (m, idx, flag, prec, conv) => {
    if (conv === '%') return '%';
    const a = args[idx ? Number(idx) - 1 : auto++];
    if (conv === 'd') {
      const v = Math.trunc(Number(a));
      return (flag === '+' && v >= 0 ? '+' : '') + String(v);
    }
    if (conv === 'f') {
      const v = Number(a);
      const p = prec ? Number(prec.slice(1)) : 6;
      return (flag === '+' && v >= 0 ? '+' : '') + v.toFixed(p);
    }
    return String(a);
  });
}

/** One string, formatted with args. Unknown keys return the key (visible in tests). */
export function t(key, ...args) {
  const s = raw(key);
  if (typeof s !== 'string') return key;
  return args.length ? format(s, args) : s;
}

/** One string array. */
export function arr(key) {
  const s = raw(key);
  return Array.isArray(s) ? s : [];
}

/** Number like Kotlin String.format(Locale.ROOT, "%.1f") */
export const f1 = (v) => Number(v).toFixed(1);
export const f2 = (v) => Number(v).toFixed(2);
/** "%+.1f" / "%+.2f" */
export const sf1 = (v) => (v >= 0 ? '+' : '') + Number(v).toFixed(1);
export const sf2 = (v) => (v >= 0 ? '+' : '') + Number(v).toFixed(2);
