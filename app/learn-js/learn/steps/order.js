// Put the lines in order: each line is a card to drag, or to move with Alt+Up and
// Alt+Down. The code in the tab follows the cards. The step's code is the right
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
    if (!card || !direction || !event.altKey) return false;
    event.preventDefault();
    const sibling = direction < 0 ? card.previousElementSibling : card.nextElementSibling;
    if (!sibling) return true;
    sibling.insertAdjacentElement(direction < 0 ? 'beforebegin' : 'afterend', card);
    card.focus();
    follow(card.parentElement, s);
    return true;
  },
};

function drag(card, start, s) {
  const list = card.parentElement;
  card.classList.add('is-dragging');
  card.setPointerCapture(start.pointerId);
  const move = (event) => {
    const others = [...list.children].filter((other) => other !== card);
    const before = others.find((other) => {
      const { top, height } = other.getBoundingClientRect();
      return event.clientY < top + height / 2;
    });
    if (before) list.insertBefore(card, before);
    else list.append(card);
  };
  const end = () => {
    card.classList.remove('is-dragging');
    card.removeEventListener('pointermove', move);
    card.removeEventListener('lostpointercapture', end);
    follow(list, s);
  };
  card.addEventListener('pointermove', move);
  card.addEventListener('lostpointercapture', end);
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
