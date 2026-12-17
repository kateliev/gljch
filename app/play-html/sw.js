// Service worker of play-html. It is the web server of the site being made:
// every tab is a file in play-html/site/, kept by the editor in the cache
// below, so links, frames, iframes and pictures find each other by their file
// names, the way they do on any website.
//
// It is in this folder, so it looks after play-html only; gljch's own service
// worker (../sw.js) has everything else. A page shown from here gets no
// scripts at all: play-html is HTML and CSS, and nothing else.

const SITE = 'play-html-site'; // not gljch-…: gljch's service worker tidies those away
const BASE = new URL('./', location).href;
const SITE_BASE = `${BASE}site/`;
const PAGE_POLICY = "default-src * data: blob:; style-src * 'unsafe-inline' data:; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";

addEventListener('install', () => skipWaiting());
addEventListener('activate', (event) => event.waitUntil(clients.claim()));

addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.url.startsWith(SITE_BASE)) event.respondWith(fromSite(request.url));
  else if (request.mode === 'navigate' && request.url.startsWith(BASE)) event.respondWith(plain(request));
});

// The editor itself. Other hosts may send the headers that gljch needs for
// wait(): with them, no page of the site could be shown in it.
async function plain(request) {
  const response = await fetch(request);
  const headers = new Headers(response.headers);
  headers.delete('Cross-Origin-Opener-Policy');
  headers.delete('Cross-Origin-Embedder-Policy');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function fromSite(address) {
  const url = new URL(address);
  url.search = '';
  if (url.pathname.endsWith('/')) url.pathname += 'index.html';
  const cache = await caches.open(SITE);
  const saved = await cache.match(url.href);
  if (saved) return answer(saved.body, saved.headers.get('Content-Type'));
  const names = (await cache.keys()).map(({ url: each }) => decodeURIComponent(each.slice(SITE_BASE.length))).sort();
  return answer(missing(decodeURIComponent(url.href.slice(SITE_BASE.length)), names), 'text/html; charset=utf-8', 404);
}

function answer(body, type, status = 200) {
  return new Response(body, {
    status,
    headers: { 'Content-Type': type, 'Content-Security-Policy': PAGE_POLICY, 'Cache-Control': 'no-store' },
  });
}

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// What a web server says to a link that goes nowhere, and a list of what is there.
function missing(name, names) {
  const pages = names.filter((each) => /\.html?$/i.test(each));
  const near = names.find((each) => each.toLowerCase() === name.toLowerCase());
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>404: no ${escape(name)}</title>
<style>body { font: 16px/1.5 ui-monospace, monospace; margin: 2em; } h1 { font-size: 22px; }</style></head>
<body>
<h1>404: there is no ${escape(name)} in your site</h1>
${near ? `<p>There is <b>${escape(near)}</b>: capital letters count in a file name.</p>` : ''}
<p>A link finds a page by its file name, which is the name on its tab. Press <b>Esc</b> and click <b>make ${escape(name)}</b> in the bar (or <b>+</b> at the tabs), or link to one of these:</p>
<ul>${pages.map((each) => `<li><a href="${escape(encodeURI(each))}">${escape(each)}</a></li>`).join('')}</ul>
</body></html>`;
}
