// The site being made, and the page that shows it. Every tab is a file in
// play-html/site/, kept in a cache that sw.js answers from, and the page is
// an <iframe> on that address: links, frames and pictures work as on any
// website.
//
// Without a service worker (some private windows), the page in front is shown
// on its own, and links between pages go nowhere.

import { morph } from './morph.js';

const CACHE = 'play-html-site'; // the same in sw.js
const TYPES = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  txt: 'text/plain; charset=utf-8', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', svg: 'image/svg+xml', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm',
};
const MAX_DEPTH = 5; // frames in frames in frames
const BOXES_CSS = `
  body * { outline: 1.5px dashed rgba(255, 0, 128, .75) !important; outline-offset: -1px !important; }
  body > * { outline-color: rgba(0, 170, 255, .85) !important; }
  body *:hover { outline: 2px solid #ff0080 !important; }
`;

export const typeOf = (name) => TYPES[name.split('.').at(-1).toLowerCase()] ?? 'application/octet-stream';
export const isPage = (name) => /\.html?$/i.test(name);

// onVisit(name): a link in the page has opened another file of the site.
// onKey(event): a key pressed in the page, which the editor's keys should have too.
// onPick({ name, tag, index }): Alt+click on something in the page, to jump to its tag.
export function createSite(frame, { hasSite, onVisit, onKey, onPick }) {
  const base = new URL('site/', location.href).href;
  const urlOf = (name) => new URL(name.split('/').map(encodeURIComponent).join('/'), base).href;
  const nameOf = (url) => (url.startsWith(base) ? decodeURIComponent(url.slice(base.length).split(/[?#]/)[0]) || 'index.html' : null);
  const cache = hasSite ? caches.open(CACHE) : null;
  const boxSheets = new WeakMap();
  let showBoxes = false;
  let shown = null; // the name of the file in front
  let isOurs = false; // the next load is one we asked for

  async function write(name, body) {
    if (!cache) return;
    await (await cache).put(urlOf(name), new Response(body, { headers: { 'Content-Type': typeOf(name) } }));
  }

  async function remove(name) {
    if (cache) await (await cache).delete(urlOf(name));
  }

  async function read(name) {
    const saved = cache && await (await cache).match(urlOf(name));
    return saved ? saved.blob() : null;
  }

  // Everything that is not in files goes: the site is the tabs, no more.
  async function keepOnly(files) {
    if (!cache) return;
    const wanted = new Set(files.map(({ name }) => urlOf(name)));
    const all = await (await cache).keys();
    await Promise.all(all.filter(({ url }) => !wanted.has(url)).map((request) => cache.then((open) => open.delete(request))));
  }

  // Every window of the page that shows the file: the page itself, or a frame in it.
  function windowsWith(name) {
    const url = urlOf(name);
    const found = [];
    const visit = (win, depth) => {
      try {
        if (win.location.href.split('#')[0] === url) found.push(win);
        for (let i = 0; i < win.frames.length && depth < MAX_DEPTH; i++) visit(win.frames[i], depth + 1);
      } catch { /* another website, in an iframe: not ours to look into */ }
    };
    if (frame.contentWindow) visit(frame.contentWindow, 0);
    return found;
  }

  // Shows a file. how:
  //   'update'  the code has changed: a page that is on the screen, even in a
  //             frame, changes in place (morph.js), and loads again only if
  //             that goes wrong
  //   'reload'  whatever shows the file loads again, fresh
  //   'open'    another tab: its page comes to the front, unless it is
  //             already on the screen
  // A picture, or a .css file, is never changed in place: the page in front
  // loads again.
  function show(file, { how = 'update', code = file.code } = {}) {
    const reloadShown = () => { if (hasSite && shown) for (const win of windowsWith(shown)) win.location.reload(); };
    if (file.kind === 'picture') return reloadShown();
    if (!hasSite) return showAlone(file, how, code);
    const there = windowsWith(file.name);
    if (!there.length) return isPage(file.name) || !shown ? go(file.name) : reloadShown(); // a .css: the page that uses it loads again
    if (how === 'open') return;
    for (const win of there) if (how === 'reload' || !morph(win, code)) win.location.reload();
  }

  // Without a service worker the page is written into the frame itself.
  function showAlone(file, how, code) {
    if (how === 'open' && shown === file.name) return;
    const isThere = shown === file.name && how === 'update' && frame.contentWindow && morph(frame.contentWindow, code);
    if (isThere) return;
    shown = file.name;
    frame.removeAttribute('src');
    frame.srcdoc = code;
  }

  function go(name) {
    shown = name;
    isOurs = true;
    frame.src = urlOf(name);
  }

  // A click in the page takes the keys there: Esc and the others still work.
  // Alt+click finds the tag that made what was clicked, and adoptedStyleSheets
  // draws the box outlines without touching the page's own HTML.
  function applyBoxes(win) {
    try {
      const doc = win?.document;
      if (!doc?.adoptedStyleSheets) return;
      let sheet = boxSheets.get(doc);
      if (showBoxes) {
        if (!sheet) {
          sheet = new win.CSSStyleSheet();
          sheet.replaceSync(BOXES_CSS);
          boxSheets.set(doc, sheet);
        }
        if (!doc.adoptedStyleSheets.includes(sheet)) doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
      } else if (sheet) {
        doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((each) => each !== sheet);
      }
    } catch { /* another website */ }
  }

  function onPickClick(event) {
    if (!event.altKey || !onPick) return;
    const element = event.target?.nodeType === 1 ? event.target : event.target?.parentElement;
    if (!element) return;
    event.preventDefault();
    event.stopPropagation();
    const doc = element.ownerDocument;
    const win = doc?.defaultView;
    let name = null;
    try { name = (win && nameOf(win.location.href)) || shown; } catch { name = shown; }
    if (!name) return;
    const tag = element.tagName.toLowerCase();
    const index = [...doc.querySelectorAll(tag)].indexOf(element);
    onPick({ name, tag, index: Math.max(0, index) });
  }

  const heard = new WeakSet(); // frames whose next pages are listened to as well
  function listen(win, depth = 0) {
    try {
      win.addEventListener('keydown', onKey); // once: it is the same function every time
      win.addEventListener('click', onPickClick, true);
      applyBoxes(win);
      for (let i = 0; i < win.frames.length && depth < MAX_DEPTH; i++) {
        const element = win.frames[i].frameElement;
        if (element && !heard.has(element)) {
          heard.add(element);
          element.addEventListener('load', () => {
            listen(element.contentWindow, depth + 1);
            let inner = null;
            try { inner = nameOf(element.contentWindow.location.href); } catch { /* another website */ }
            if (inner) onVisit(inner, { inFrame: true });
          });
        }
        listen(win.frames[i], depth + 1);
      }
    } catch { /* another website */ }
  }

  frame.addEventListener('load', () => {
    listen(frame.contentWindow);
    let name = null;
    try { name = nameOf(frame.contentWindow.location.href); } catch { /* a link to another website */ }
    const wasOurs = isOurs;
    isOurs = false;
    if (!name) return;
    const changed = name !== shown;
    shown = name;
    if (!wasOurs && changed) onVisit(name, { inFrame: false });
  });

  function setBoxes(on = !showBoxes) {
    showBoxes = Boolean(on);
    if (frame.contentWindow) listen(frame.contentWindow);
    return showBoxes;
  }

  return {
    write, remove, read, keepOnly, show, go, urlOf, setBoxes,
    get boxes() { return showBoxes; },
    get shown() { return shown; },
    picture: () => pictureOf(frame, { withBoxes: showBoxes }),
  };
}

// --- a picture of the page

const SVG = 'http://www.w3.org/2000/svg';
const NOT_XML = /[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu;

// A canvas as big as the screen, with the page where it is on it, frames and
// all. Browsers can draw an SVG with a copy of a page in it, as long as
// everything in it is inside it: pictures go along as data. Pictures from
// other websites may not come along.
export async function pictureOf(frame, { withBoxes = false } = {}) {
  const scale = devicePixelRatio;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(innerWidth * scale);
  canvas.height = Math.round(innerHeight * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  const box = frame.getBoundingClientRect();
  await drawWindow(ctx, frame, box.left + frame.clientLeft, box.top + frame.clientTop, 0, withBoxes);
  return canvas;
}

async function drawWindow(ctx, frame, x, y, depth, withBoxes = false) {
  let win = null;
  try {
    win = frame.contentWindow;
    if (!win?.document?.documentElement) return;
  } catch {
    return; // another website
  }
  const doc = win.document;
  const width = frame.clientWidth;
  const height = frame.clientHeight;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.fillStyle = getComputedStyle(doc.documentElement).backgroundColor;
  if (ctx.fillStyle === 'rgba(0, 0, 0, 0)' || /rgba\(.*, 0\)$/.test(ctx.fillStyle)) ctx.fillStyle = '#fff';
  ctx.fillRect(x, y, width, height);
  try {
    ctx.drawImage(await imageOf(doc, width, height, win, withBoxes), x, y, width, height);
  } catch { /* nothing that can be drawn */ }
  if (depth < MAX_DEPTH) {
    for (const inner of doc.querySelectorAll('iframe, frame')) {
      const box = inner.getBoundingClientRect();
      await drawWindow(ctx, inner, x + box.left + inner.clientLeft, y + box.top + inner.clientTop, depth + 1, withBoxes);
    }
  }
  ctx.restore();
}

async function imageOf(doc, width, height, win, withBoxes = false) {
  const copy = doc.documentElement.cloneNode(true);
  const from = [...doc.documentElement.querySelectorAll('*')];
  const to = [...copy.querySelectorAll('*')];
  await Promise.all(from.map(async (element, i) => {
    const each = to[i];
    if (element.matches('img')) each.setAttribute('src', await dataOf(element.currentSrc || element.src).catch(() => ''));
    else if (element.matches('input')) each.setAttribute('value', element.value);
    else if (element.matches('link[rel~="stylesheet"]')) {
      const style = doc.createElement('style');
      style.textContent = await fetch(element.href).then((answer) => answer.text()).catch(() => '');
      each.replaceWith(style);
    } else if (element.matches('iframe, frame')) each.removeAttribute('src');
    else if (element.matches('script, audio, video')) each.removeAttribute('src');
  }));
  copy.querySelectorAll('meta, title, script').forEach((element) => element.remove());
  if (withBoxes) {
    const boxes = doc.createElement('style');
    boxes.textContent = BOXES_CSS;
    copy.append(boxes);
  }
  copy.style.translate = `${-win.scrollX}px ${-win.scrollY}px`;

  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  const object = document.createElementNS(SVG, 'foreignObject');
  object.setAttribute('width', width);
  object.setAttribute('height', height);
  object.append(copy);
  svg.append(object);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg).replace(NOT_XML, ''))}`;
  await image.decode();
  return image;
}

async function dataOf(src) {
  if (!src || src.startsWith('data:')) return src;
  const blob = await (await fetch(src)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
