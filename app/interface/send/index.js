// A program goes to a phone as a QR code of a link that has all of it inside.

import { $ } from '../shared/scripts/dom.js';
import { drawIcons } from '../shared/icons/icons.js';
import { makeQr } from './qr.js';

const MAX_LENGTH = 2000; // of a link: with more, the squares get too small for a phone to see
const QUIET = 4; // white squares all around, or cameras do not find it
const SMALLEST = 2; // pixels in a square
const ROOM = { width: 80, height: 260 }; // that the window needs around the code

// texts: content/send.js
export function createSend(panel, { texts, onCopy }) {
  panel.innerHTML = `
    <div class="send__window shadow" role="dialog" aria-modal="true" aria-labelledby="send-title">
      <div class="send__bar"><b id="send-title"></b>
        <button class="button button--icon" data-close title="Close (Esc)" aria-label="Close"><i data-icon="close"></i></button></div>
      <canvas class="send__code" role="img" aria-label="QR code"></canvas>
      <p class="send__text"></p>
      <p class="send__text send__local"></p>
      <button class="button" data-copy><i data-icon="link"></i><span></span></button>
    </div>`;
  drawIcons(panel);
  const canvas = $('canvas', panel);
  const copy = $('[data-copy]', panel);
  $('#send-title', panel).textContent = texts.title;
  $('span', copy).textContent = texts.copy;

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

  function open(link) {
    const rows = link.length <= MAX_LENGTH ? makeQr(link) : null;
    if (rows) draw(rows);
    canvas.hidden = !rows;
    $('.send__text', panel).textContent = rows ? texts.how : texts.tooBig;
    $('.send__local', panel).textContent = ['localhost', '127.0.0.1'].includes(new URL(link).hostname) ? texts.local : '';
    copy.onclick = () => { close(); onCopy(link); };
    panel.hidden = false;
    $('[data-close]', panel).focus();
  }

  function close() { panel.hidden = true; }

  $('[data-close]', panel).onclick = close;
  panel.addEventListener('click', (event) => { if (event.target === panel) close(); });

  return { open, close };
}
