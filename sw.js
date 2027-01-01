// App shell for Habit Streak Tracker.
//
// Paths are relative to this file so the same worker works at the site root
// and under a GitHub Pages /repo/ path. Bump CACHE when a precached file
// should replace an older copy for someone who is offline.

var CACHE = 'habit-streak-tracker-v6';

var SHELL = [
  './',
  './index.html',
  './theme.css',
  './theme.js',
  './styles.css',
  './app.js',
  './streak.js',
  './favicon.svg',
  './logo.svg',
  './fonts/inter-latin.woff2',
  './og.png',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './assets/glow-band.png',
  './assets/glow-phone.png',
  './docs/desktop.png',
  './docs/screenshot-narrow.png'
];

var WORKER_PATH = new URL('./sw.js', self.location.href).pathname;

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE) return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Leave the worker script to the browser so an update can replace it.
  if (url.pathname === WORKER_PATH) return;

  event.respondWith(fromNetwork(event, request));
});

function fromNetwork(event, request) {
  return fetch(request).then(function (response) {
    if (response && response.status === 200 && response.type === 'basic') {
      var copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(function (cache) {
        return cache.put(request, copy);
      }));
    }
    if (response && response.ok) return response;
    return cached(request).then(function (saved) {
      return saved || response;
    });
  }).catch(function () {
    return cached(request).then(function (saved) {
      if (saved) return saved;
      if (request.mode === 'navigate') {
        return caches.match('./index.html').then(function (shell) {
          if (shell) return shell;
          return caches.match('./');
        }).then(function (shell) {
          return shell || Response.error();
        });
      }
      return Response.error();
    });
  });
}

function cached(request) {
  return caches.match(request);
}
