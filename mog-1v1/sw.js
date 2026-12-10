// Service worker: app shell precached (opens fast, works offline after the first visit).
// Models, audio, fonts and the MediaPipe files (jsDelivr) are cached the first time they load (cache first).
// Bump VERSION on every release so phones get the new files.
const VERSION = 'mog-v1.0.0-1';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/app-state.js', 'js/audio.js', 'js/camera.js', 'js/combo.js', 'js/engine.js', 'js/game.js', 'js/hype.js',
  'js/i18n.js', 'js/lines.js', 'js/moves.js', 'js/overlay.js', 'js/players.js', 'js/progress.js', 'js/roasts.js',
  'js/scoring.js', 'js/share.js', 'js/sheets.js', 'js/songs.js', 'js/tokens.js', 'js/ui.js',
  'js/data/lines.js', 'js/data/roasts.js', 'js/data/strings.js',
  'icons/icon-192.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
];
const RUNTIME = 'mog-runtime-1'; // big immutable files: kept across app versions

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== RUNTIME).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const isRuntime = (url) => url.hostname === 'cdn.jsdelivr.net' || /\/(models|audio|fonts)\//.test(url.pathname);

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (isRuntime(url)) {
    e.respondWith(caches.open(RUNTIME).then(async (c) => {
      const hit = await c.match(req, { ignoreVary: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone()).catch(() => {});
      return res;
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  // App shell: stale-while-revalidate (opens fast; the next start gets the fresh files).
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: req.mode === 'navigate' });
    const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()).catch(() => {}); return res; });
    if (hit) { net.catch(() => {}); return hit; }
    return net.catch(() => c.match('index.html'));
  }));
});
