// Put the lines in order: each line is a card to drag, or to move with
// Ctrl+Alt+Up and Ctrl+Alt+Down, as lines move in the code. The code in the tab
// follows the cards. The step's code is the right
// order; it starts mixed up, the same way every time.

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';

export const order = {
  start: ({ step, lesson }) => mixed(step.code, `${lesson.id}/${step.code}`),
  render({ texts, code }) {
    const lines = code().replace(/\n$/, '').split('\n');
    return `<p class="learn__note">${escapeHtml(texts.dragLines)}</p>
      <ol class="learn__cards" translate="no">${lines.map((line) => `<li class="learn__card" tabindex="0" data-line="${escapeHtml(line)}"><span class="learn__grip" aria-hidden="true"></span><code>${escapeHtml(line) || ' '}</code></li>`).join('')}</ol>`;
  },
  pointer(event, s) {
    const card = event.target.closest('.learn__card');
    if (!card || event.button > 0) return false;
    event.preventDefault();
    drag(card, event, s);
    return true;
  },
  key(event, s) {
    const card = event.target.closest('.learn__card');
    const direction = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!card || !direction || !event.altKey || !event.ctrlKey) return false;
    event.preventDefault();
    const sibling = direction < 0 ? card.previousElementSibling : card.nextElementSibling;
    if (!sibling) return true;
    glide(card.parentElement, () => sibling.insertAdjacentElement(direction < 0 ? 'beforebegin' : 'afterend', card));
    card.focus();
    follow(card.parentElement, s);
    return true;
  },
};

const MOVE_MS = 160; // as long as the transitions in learn.css
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// The card is lifted and floats under the pointer; the others slide apart to
// make room where it would land, and on letting go it settles there. Nothing
// moves in the page until then: the list holds the pointer, and only
// `translate` changes, so every card stays where the pointer found it.
function drag(card, start, s) {
  const list = card.parentElement;
  const cards = [...list.children];
  const from = cards.indexOf(card);
  const tops = cards.map((one) => one.getBoundingClientRect().top);
  const step = cards.length > 1 ? tops[1] - tops[0] : card.offsetHeight;
  const room = [tops[0] - tops[from] - step / 2, tops.at(-1) - tops[from] + step / 2]; // how far it may float
  let to = from;
  list.setPointerCapture(start.pointerId);
  list.classList.add('is-sorting');
  card.classList.add('is-lifted', 'shadow');

  const move = (event) => {
    const dy = Math.max(room[0], Math.min(room[1], event.clientY - start.clientY));
    card.style.translate = `0 ${dy}px`;
    const next = Math.max(0, Math.min(cards.length - 1, from + Math.round(dy / step)));
    if (next === to) return;
    to = next;
    cards.forEach((other, i) => {
      const shift = (from < to && i > from && i <= to) ? -step : (to < from && i >= to && i < from) ? step : 0;
      if (other !== card) other.style.translate = shift ? `0 ${shift}px` : '';
    });
  };

  const drop = () => {
    list.removeEventListener('pointermove', move);
    list.removeEventListener('lostpointercapture', drop);
    card.classList.add('is-settling');
    card.style.translate = `0 ${(to - from) * step}px`;
    setTimeout(() => {
      list.classList.remove('is-sorting');
      card.classList.remove('is-lifted', 'is-settling', 'shadow');
      for (const one of cards) one.style.translate = '';
      list.insertBefore(card, cards.filter((other) => other !== card)[to] ?? null);
      if (to !== from) follow(list, s);
      card.focus({ preventScroll: true });
    }, calm() ? 0 : MOVE_MS);
  };

  list.addEventListener('pointermove', move);
  list.addEventListener('lostpointercapture', drop);
}

// A change in the order, shown as the cards sliding from where they were.
function glide(list, change) {
  const cards = [...list.children];
  const before = cards.map((card) => card.getBoundingClientRect().top);
  change();
  if (calm()) return;
  cards.forEach((card, i) => {
    const distance = before[i] - card.getBoundingClientRect().top;
    card.style.translate = distance ? `0 ${distance}px` : '';
  });
  list.getBoundingClientRect(); // drawn where they were first
  list.classList.add('is-gliding');
  for (const card of cards) card.style.translate = '';
  setTimeout(() => list.classList.remove('is-gliding'), MOVE_MS);
}

// The code in the tab, in the order of the cards.
function follow(list, s) {
  s.write([...list.children].map((card) => card.dataset.line).join('\n') + '\n');
}

// The same mix for the same step, and never the right order.
function mixed(code, seed) {
  const lines = code.replace(/\n$/, '').split('\n');
  let n = [...seed].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) >>> 0, 7);
  const random = () => { n = (n * 1664525 + 1013904223) >>> 0; return n / 2 ** 32; };
  const shuffled = lines.slice();
  for (let tries = 0; tries < 10 && shuffled.join('\n') === lines.join('\n'); tries++) {
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
  }
  return shuffled.join('\n') + '\n';
}
