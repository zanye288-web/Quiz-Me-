// Quiz Me! Progressive Web App Service Worker
// Offline-first caching engine for app shell, static assets, Mistake Notebook, and Quiz History.

const SHELL_CACHE_NAME = 'quizme-shell-v6';
const DATA_CACHE_NAME = 'quizme-data-v6';

// Core essential app shell assets
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.svg',
  '/icon-192.svg',
  '/icon-512.svg',
];

// Install Event: Precache core app shell immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE_NAME)
      .then((cache) => {
        console.log('[ServiceWorker] Precaching app shell assets');
        return cache.addAll(PRECACHE_ASSETS);
      })
      .then(() => self.skipWaiting())
      .catch((err) => {
        console.warn('[ServiceWorker] Precache notice:', err);
      })
  );
});

// Activate Event: Clear stale legacy caches and claim all clients immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== SHELL_CACHE_NAME && cacheName !== DATA_CACHE_NAME) {
              console.log('[ServiceWorker] Purging legacy cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => self.clients.claim())
  );
});

// Fetch Event: Intelligent offline-first strategy
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Only handle GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Skip non-http/https protocols (extensions, chrome://, data:)
  if (!url.protocol.startsWith('http')) {
    return;
  }

  // Never cache Vite dev modules or versioned pre-bundled deps
  if (
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/@vite/') ||
    url.pathname.startsWith('/@react-refresh') ||
    url.pathname.startsWith('/@fs/') ||
    url.pathname.startsWith('/src/') ||
    url.searchParams.has('v')
  ) {
    return;
  }

  // 1. Offline-First Virtual Data Endpoints (Mistake Notebook & History)
  if (url.pathname.startsWith('/offline-data/')) {
    event.respondWith(
      caches.open(DATA_CACHE_NAME).then(async (cache) => {
        const cachedResponse = await cache.match(request);
        if (cachedResponse) {
          return cachedResponse;
        }
        return new Response(JSON.stringify({ items: [], offlineFallback: true }), {
          headers: { 'Content-Type': 'application/json' },
        });
      })
    );
    return;
  }

  // 2. Navigation Requests: Network-First with cached index.html / app shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(SHELL_CACHE_NAME).then((cache) => {
              cache.put('/', copy.clone());
              cache.put('/index.html', copy);
            });
          }
          return response;
        })
        .catch(async () => {
          // Offline fallback to precached app shell
          const cachedResponse = await caches.match('/');
          if (cachedResponse) return cachedResponse;
          const cachedIndex = await caches.match('/index.html');
          if (cachedIndex) return cachedIndex;

          return new Response(
            `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Quiz Me! Offline</title></head><body style="font-family:sans-serif;padding:2rem;text-align:center;background:#0f172a;color:#fff;"><h1>⚡ Quiz Me! Offline Mode</h1><p>Your Mistake Notebook and Quiz History are cached locally.</p><button onclick="window.location.reload()" style="padding:0.75rem 1.5rem;background:#4f46e5;color:#fff;border:none;border-radius:1rem;font-weight:bold;cursor:pointer;">Refresh App</button></body></html>`,
            { headers: { 'Content-Type': 'text/html' } }
          );
        })
    );
    return;
  }

  // 3. Static Assets: JS bundles, CSS, SVG, PNG, fonts
  const isStaticAsset =
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.ico') ||
    url.pathname.endsWith('.woff2') ||
    url.pathname.includes('/assets/') ||
    url.hostname.includes('fonts.gstatic.com') ||
    url.hostname.includes('fonts.googleapis.com');

  if (isStaticAsset) {
    // Cache-First with background network update (Stale-While-Revalidate)
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            const contentType = networkResponse.headers.get('content-type') || '';
            const isValidMime =
              !url.pathname.endsWith('.js') || !contentType.includes('text/html');

            if (networkResponse && networkResponse.status === 200 && isValidMime) {
              const clone = networkResponse.clone();
              caches.open(SHELL_CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return networkResponse;
          })
          .catch(() => cached || new Response('', { status: 408 }));

        return cached || fetchPromise;
      })
    );
    return;
  }

  // 4. API Endpoints: Network-first, fallback to data cache
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(DATA_CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return new Response(
            JSON.stringify({
              error: 'Offline mode active. Using local cached records.',
              isOffline: true,
            }),
            { status: 503, headers: { 'Content-Type': 'application/json' } }
          );
        })
    );
    return;
  }

  // Default: Network with Cache fallback
  event.respondWith(
    fetch(request).catch(async () => {
      const match = await caches.match(request);
      if (match) return match;
      return new Response('', { status: 408 });
    })
  );
});

// Message Listener for explicit client synchronization
self.addEventListener('message', (event) => {
  if (!event.data) return;

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  // Cache Mistake Notebook data into persistent service worker cache
  if (event.data.type === 'CACHE_MISTAKES_DATA') {
    const payload = event.data.payload;
    caches.open(DATA_CACHE_NAME).then((cache) => {
      const req = new Request('/offline-data/mistakes.json');
      const res = new Response(JSON.stringify(payload), {
        headers: { 'Content-Type': 'application/json', 'X-Offline-Saved': String(Date.now()) },
      });
      cache.put(req, res);
      console.log('[ServiceWorker] Mistake Notebook cached offline:', payload?.length || 0, 'items');
    });
  }

  // Cache Past Quiz History records into persistent service worker cache
  if (event.data.type === 'CACHE_HISTORY_DATA') {
    const payload = event.data.payload;
    caches.open(DATA_CACHE_NAME).then((cache) => {
      const req = new Request('/offline-data/history.json');
      const res = new Response(JSON.stringify(payload), {
        headers: { 'Content-Type': 'application/json', 'X-Offline-Saved': String(Date.now()) },
      });
      cache.put(req, res);
      console.log('[ServiceWorker] Quiz History cached offline:', payload?.length || 0, 'records');
    });
  }

  // Cache individual quiz for offline simulation
  if (event.data.type === 'CACHE_QUIZ_DATA') {
    const { key, payload } = event.data;
    if (key && payload) {
      caches.open(DATA_CACHE_NAME).then((cache) => {
        const req = new Request(`/offline-quiz/${encodeURIComponent(key)}`);
        const res = new Response(JSON.stringify(payload), {
          headers: { 'Content-Type': 'application/json' },
        });
        cache.put(req, res);
        console.log('[ServiceWorker] Offline quiz cached:', key);
      });
    }
  }
});

// Background Sync Event: Wake active client windows to flush pending quiz logs & XP updates
self.addEventListener('sync', (event) => {
  if (event.tag === 'quizme-sync-outbox') {
    event.waitUntil(
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clients) => {
          clients.forEach((client) => {
            client.postMessage({
              type: 'TRIGGER_BACKGROUND_SYNC',
              tag: event.tag,
              triggeredAt: Date.now(),
            });
          });
        })
        .catch((err) => {
          console.warn('[ServiceWorker] Background sync dispatch notice:', err);
        })
    );
  }
});

