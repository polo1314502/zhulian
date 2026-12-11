// 網路優先，離線才用快取。更新遊戲後連上網再開一次就會拿到新檔。
const CACHE = 'zhulian-v7';
const ASSETS = [
  './index.html',
  './manifest.json',
  './css/style.css',
  './vendor/phaser.min.js',
  './icons/icon-32.png',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/main.js',
  './js/config.js',
  './js/theme.js',
  './js/phaser.js',
  './js/auth.js',
  './js/audio.js',
  './js/dom.js',
  './js/board.js',
  './js/battle-calc.js',
  './js/storage.js',
  './js/ui.js',
  './js/data/roster.js',
  './js/data/cards.js',
  './js/data/enemies.js',
  './js/scenes/menu.js',
  './js/scenes/chapter.js',
  './js/scenes/gacha.js',
  './js/scenes/team.js',
  './js/scenes/settings.js',
  './js/scenes/battle.js',
  './js/scenes/result.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (path.includes('/cards/') || path.includes('/art/')) {
    event.respondWith(fetch(request));
    return;
  }
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request).then((hit) => hit || caches.match('./index.html'))),
  );
});
