// A whole text site (every .html and .css tab) packed into a link after #,
// which browsers never send to a server, and a QR code to open it on a phone.

import { $ } from '../interface/shared/scripts/dom.js';
import { makeQr } from '../interface/send/qr.js';
import { drawIcons } from './icons.js';

const VERSION = 1;
const MAX_LENGTH = 100_000;
const MAX_TEXT = 1_000_000;
const MAX_FILES = 30;
const MAX_QR_LENGTH = 2000;
const QUIET = 4;
const SMALLEST = 2;
const ROOM = { width: 80, height: 260 };

export async function makeSiteLink(files, current = null) {
  const pages = files.filter((file) => file.kind !== 'picture');
  if (!pages.length) return null;
  const active = Math.max(0, pages.indexOf(current));
  const payload = JSON.stringify([active, ...pages.map(({ name, code }) => [name, code])]);
  const link = new URL(location.href);
  link.hash = `s=${toLetters([VERSION, ...await deflate(payload)])}`;
  return { href: link.href, count: pages.length, skippedPictures: files.length - pages.length };
}

export async function takeSiteLink() {
  const parts = new URLSearchParams(location.hash.slice(1));
  const packed = parts.get('s');
  if (!packed) return null;
  history.replaceState(null, '', location.pathname + location.search);
  if (packed.length > MAX_LENGTH) throw new Error('too long');
  const bytes = toBytes(packed);
  if (bytes[0] !== VERSION) throw new Error('made by a newer play-html');
  const text = await inflate(bytes.subarray(1));
  if (text.length > MAX_TEXT) throw new Error('too long');
  const [active, ...entries] = JSON.parse(text);
  if (!entries.length || entries.length > MAX_FILES) throw new Error('bad site');
  const files = entries.map(([name, code]) => {
    if (typeof name !== 'string' || typeof code !== 'string') throw new Error('bad file');
    return { name, code: code.replaceAll('\r\n', '\n') };
  });
  return { active: Number.isInteger(active) ? active : 0, files };
}

export function createSend(panel, { onCopy }) {
  panel.innerHTML = `
    <div class="send__window shadow" role="dialog" aria-modal="true" aria-labelledby="send-title">
      <div class="send__bar"><b id="send-title">Send site to phone</b>
        <button class="button button--icon" data-close title="Close (Esc)" aria-label="Close"><i data-icon="close"></i></button></div>
      <canvas class="send__code" role="img" aria-label="QR code"></canvas>
      <p class="send__text"></p>
      <p class="send__text send__local"></p>
      <button class="button" data-copy><i data-icon="link"></i><span>copy the link</span></button>
    </div>`;
  drawIcons(panel);
  const canvas = $('canvas', panel);
  const copy = $('[data-copy]', panel);

  function draw(rows) {
    const squares = rows.length + QUIET * 2;
    const room = Math.min(innerWidth - ROOM.width, innerHeight - ROOM.height);
    const scale = Math.max(SMALLEST, Math.floor((room * devicePixelRatio) / squares));
    canvas.width = canvas.height = squares * scale;
    canvas.style.width = `${canvas.width / devicePixelRatio}px`;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    rows.forEach((row, y) => row.forEach((isDark, x) => {
      if (isDark) ctx.fillRect((x + QUIET) * scale, (y + QUIET) * scale, scale, scale);
    }));
  }

  function open(link, { skippedPictures = 0 } = {}) {
    const rows = link.length <= MAX_QR_LENGTH ? makeQr(link) : null;
    if (rows) draw(rows);
    canvas.hidden = !rows;
    const note = skippedPictures ? ' (Your added pictures stay on this computer.)' : '';
    $('.send__text', panel).textContent = rows
      ? `Point the phone's camera at this, and tap the link to open your site there.${note}`
      : `This site has too much text for a QR code. Copy the link, and send it in a message.${note}`;
    $('.send__local', panel).textContent = ['localhost', '127.0.0.1'].includes(new URL(link).hostname)
      ? 'This play-html runs on your own computer, and a phone cannot reach localhost. It works from gljch.com.'
      : '';
    copy.onclick = () => { close(); onCopy(link); };
    panel.hidden = false;
    $('[data-close]', panel).focus();
  }

  function close() { panel.hidden = true; }

  $('[data-close]', panel).onclick = close;
  panel.addEventListener('click', (event) => { if (event.target === panel) close(); });

  return { open, close, get isOpen() { return !panel.hidden; } };
}

function toLetters(bytes) {
  const letters = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return btoa(letters).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function toBytes(letters) {
  return Uint8Array.from(atob(letters.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0));
}

const deflate = async (text) => new Uint8Array(await through(new CompressionStream('deflate-raw'), text).arrayBuffer());
const inflate = (bytes) => through(new DecompressionStream('deflate-raw'), bytes).text();
const through = (stream, data) => new Response(new Blob([data]).stream().pipeThrough(stream));
