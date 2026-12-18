// Service worker. See interface/offline/index.js for why it exists.
//
// It must stay in this folder: a service worker only controls what is below it.
//
// It keeps the whole site on the device, one version at a time. The page always
// opens from there and never waits for the network. Newer versions are collected
// in the background, and change places only when a page loads, so that old and new
// files never meet. files.json lists all files with their hashes, and
// all-files.json has everything in them; tools/files.py makes both when the site is
// published.

// What a program may reach from inside its worker (every page has one): nothing but our own files. It
// may see the camera and hear the microphone, so it must not be able to send
// anything anywhere. (tools/serve.py reads this line, too.) The page has rules
// of its own, in each index.html.
const PROGRAMS = ['/api/worker.js', '/learn-js/worker.js'];
const PROGRAM_POLICY = "default-src 'none'; script-src 'self' 'unsafe-eval'";

const FONTS = 'gljch-fonts';
const FONT_HOSTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

const STATE = 'gljch-state';
const FILES = 'gljch-files-'; // and the version
const TYPES = {
  css: 'text/css', html: 'text/html; charset=utf-8', js: 'text/javascript', json: 'application/json',
  png: 'image/png', svg: 'image/svg+xml', webmanifest: 'application/manifest+json',
};
const BASE = new URL('./', location).href;

addEventListener('install', (event) => {
  skipWaiting();
  event.waitUntil(update());
});
addEventListener('activate', (event) => event.waitUntil(tidy().then(() => clients.claim())));

addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const { origin } = new URL(request.url);
  if (origin === location.origin) event.respondWith(ours(request));
  else if (FONT_HOSTS.includes(origin)) event.respondWith(fonts(request));
});

addEventListener('message', (event) => {
  if (event.data !== 'is there a newer one?') return;
  event.waitUntil(update().then((isThere) => isThere && event.source.postMessage('there is a newer one')).catch(() => {})); // offline
});

// --- what is kept

// { current: { id, files }, next: the same }, where files is { path: hash }. In a
// cache, because the browser ends a service worker whenever it likes.
let state = null;

async function getState() {
  state ??= await caches.match(`${BASE}state`, { cacheName: STATE }).then((saved) => saved?.json()) ?? {};
  return state;
}

async function setState(next) {
  state = next;
  await (await caches.open(STATE)).put(`${BASE}state`, new Response(JSON.stringify(state)));
}

async function tidy() {
  const { current, next } = await getState();
  const good = [FONTS, STATE, ...[current, next].filter(Boolean).map(({ id }) => FILES + id)];
  await Promise.all((await caches.keys()).filter((name) => name.startsWith('gljch') && !good.includes(name)).map((name) => caches.delete(name)));
}

// Collects the newest version, if it is not here yet. Says whether there is one
// waiting for the next load.
let updating = null;
function update() {
  updating ??= collect().finally(() => { updating = null; });
  return updating;
}

async function collect() {
  const response = await fetch(`${BASE}files.json`, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`files.json: ${response.status}`);
  const list = await response.arrayBuffer();
  const id = await hashOf(list);
  const files = JSON.parse(new TextDecoder().decode(list));
  const { current, next } = await getState();
  if (current?.id === id || next?.id === id) return Boolean(next && next.id === id);

  const cache = await caches.open(FILES + id);
  const all = current ? {} : await fetch(`${BASE}all-files.json?${id}`).then((answer) => answer.json()).catch(() => ({}));
  await Promise.all(Object.entries(files).map(async ([path, hash]) => {
    const isSame = current?.files[path] === hash;
    const kept = isSame && await caches.match(BASE + path, { cacheName: FILES + current.id });
    await cache.put(BASE + path, kept || answerWith(path, await unpack(all[path], hash) ?? await download(path, hash)));
  }));
  await setState(current ? { current, next: { id, files } } : { current: { id, files } });
  await tidy();
  return Boolean(current);
}

// Only exactly the file that was listed: the site can change in the meantime.
async function unpack(text, hash) {
  if (text === undefined) return null;
  const content = new TextEncoder().encode(text);
  return await hashOf(content) === hash ? content : null;
}

async function download(path, hash) {
  const response = await fetch(`${BASE}${path}?${hash}`);
  const content = await response.arrayBuffer();
  if (!response.ok || await hashOf(content) !== hash) throw new Error(`${path} is not the file it should be`);
  return content;
}

const answerWith = (path, content) => new Response(content, { headers: { 'Content-Type': TYPES[path.split('.').at(-1)] } });

async function hashOf(content) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', content));
  return Array.from(hash.subarray(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// --- answering

async function ours(request) {
  const url = request.url.split(/[?#]/)[0];
  let { current, next } = await getState();
  if (request.mode === 'navigate' && next) {
    current = next;
    await setState({ current });
    await tidy();
  }
  const path = `${url.slice(BASE.length)}${url.endsWith('/') ? 'index.html' : ''}`; // a folder is its index.html
  const saved = current?.files[path] && await caches.match(BASE + path, { cacheName: FILES + current.id });
  return isolate(saved || await fetch(request), url);
}

// Fonts never change at the same address: the saved copy is always good.
async function fonts({ url }) {
  const cache = await caches.open(FONTS);
  const saved = await cache.match(url);
  if (saved) return saved;
  const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (response.ok) await cache.put(url, response.clone());
  return response;
}

function isolate(response, url) {
  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  if (PROGRAMS.some((program) => new URL(url).pathname.endsWith(program))) headers.set('Content-Security-Policy', PROGRAM_POLICY);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
