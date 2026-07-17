/**
 * ADB助手 - Service Worker
 * PWA 离线缓存支持
 */
const CACHE_NAME = 'adb-helper-v3';

const PRECACHE_URLS = [
  './',
  'css/app.css',
  'js/config.js',
  'js/api.js',
  'js/webadb.js',
  'js/router.js',
  'js/pages/connect.js',
  'js/pages/apps.js',
  'js/pages/files.js',
  'js/pages/control.js',
  'js/pages/terminal.js',
  'js/pages/device.js',
  'manifest.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // Skip API calls - always go network
  if (event.request.url.includes('/api/')) {
    return;
  }

  event.respondWith(
    caches.match(event.request)
      .then((response) => {
        if (response) {
          return response;
        }
        return fetch(event.request).then((response) => {
          // Don't cache non-OK responses
          if (!response || response.status !== 200) {
            return response;
          }
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, clone);
          });
          return response;
        });
      })
      .catch(() => {
        // Offline fallback
        return caches.match('./');
      })
  );
});
