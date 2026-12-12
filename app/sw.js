// Service worker. See interface/offline/index.js for why it exists.
//
// It must stay in this folder: a service worker only controls what is below it.

const CACHE = 'gljch-1';
const FONT_HOSTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

// Files already checked against the server since the page was opened. Every run
// starts a new worker, and that must not wait for the network again.
const fresh = new Set();

// Set by the first request that fails or is too slow, so that the rest of the
// page does not wait for the same dead network, file after file.
let isOffline = false;
const PATIENCE_MS = 4000;

addEventListener('install', () => skipWaiting());
addEventListener('activate', (event) => event.waitUntil(clients.claim()));

addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const { origin } = new URL(request.url);
  if (origin === location.origin) {
    if (request.mode === 'navigate') {
      fresh.clear();
      isOffline = false;
    }
    event.respondWith(ours(request));
  } else if (FONT_HOSTS.includes(origin)) {
    event.respondWith(fonts(request));
  }
});

// Our own files: the newest there is, or the saved copy when offline.
async function ours({ url }) {
  const cache = await caches.open(CACHE);
  const key = url.split('#')[0];
  const saved = await cache.match(key, { ignoreSearch: true });
  if (saved && (isOffline || fresh.has(key))) return isolate(saved);
  try {
    const response = await fetch(key, {
      cache: 'no-cache',
      signal: saved ? AbortSignal.timeout(PATIENCE_MS) : null,
    });
    if (response.ok) {
      await cache.put(key, response.clone());
      fresh.add(key);
    }
    return isolate(response);
  } catch (error) {
    if (!saved) throw error;
    isOffline = true;
    return isolate(saved);
  }
}

// Fonts never change at the same address: the saved copy is always good.
async function fonts({ url }) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(url);
  if (saved) return saved;
  const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (response.ok) await cache.put(url, response.clone());
  return response;
}

function isolate(response) {
  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
