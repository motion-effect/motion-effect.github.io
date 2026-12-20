const CACHE_NAME = 'motion-effect-v13';
const APP_SHELL = [
  './',
  './index.html',
  './features.html',
  './gallery.html',
  './downloads.html',
  './site.css',
  './site.js',
  './versions.json',
  './app.html',
  './create-project.html',
  './akun.html',
  './offline.html',
  './manifest.webmanifest',
  './pwa.js',
  './download.js',
  './app-shell.css',
  './profile-pro.css',
  './profile-pro.js',
  './app-shell.js',
  './video-editor.css',
  './video-editor.js',
  './i18n.js',
  './locales/id.js',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './assets/logo-neon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/latest.json')) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(event.request);
          return cached || caches.match('./offline.html');
        })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        if (!response.ok) return response;
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
        return response;
      });
    })
  );
});