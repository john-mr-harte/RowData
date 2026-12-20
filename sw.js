// Offline support. App files: served from cache, refreshed in the background.
// Data files: network first, so new results show as soon as they are pushed; cache when offline.
// Bump CACHE whenever an app file changes, and list every new app file in SHELL.
const CACHE = 'rowdata-v7';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/chart.js', 'js/clubs.js', 'js/data.js', 'js/dom.js', 'js/format.js', 'js/rules.js',
  'js/views/builder.js', 'js/views/calc.js', 'js/views/clubs.js', 'js/views/crews.js', 'js/views/data-info.js', 'js/views/lineups.js',
  'js/views/prog-times.js', 'js/views/records.js', 'js/views/training.js',
  'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

async function fetchAndCache(request) {
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

async function dataResponse(request) {
  try {
    return await fetchAndCache(request);
  } catch (error) {
    const cached = await caches.match(request);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/data/')) {
    event.respondWith(dataResponse(request));
    return;
  }
  const refresh = fetchAndCache(request);
  event.waitUntil(refresh.catch(() => {})); // offline: the cached copy is enough
  event.respondWith(caches.match(request).then(cached => cached || refresh));
});
