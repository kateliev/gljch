// Change a number: the code is shown with every plain number as a chip to drag
// left and right. The code in the tab follows, and a program that runs runs again.
// Alt+Up and Alt+Down in the code do the same.

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';
import { tokenize } from '../../../engine/javascript.js';

const PIXELS_PER_STEP = 6;
const PLAIN = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;

const numbersIn = (code) => tokenize(code).filter(({ kind, text }) => kind === 'number' && PLAIN.test(text));

export const tweak = {
  render({ texts, code }) {
    let n = 0;
    const html = tokenize(code()).map(({ kind, text }) => (kind === 'number' && PLAIN.test(text)
      ? `<button class="learn__number" data-number="${n++}" title="${escapeHtml(texts.scrub)}">${text}</button>`
      : escapeHtml(text))).join('');
    return `<div class="listing learn__listing" translate="no"><pre>${html}</pre></div>`;
  },
  pointer(event, s) {
    const chip = event.target.closest('.learn__number');
    if (!chip || event.button > 0) return false;
    event.preventDefault();
    scrub(chip, event, s);
    return true;
  },
};

function scrub(chip, start, s) {
  const index = Number(chip.dataset.number);
  const from = chip.textContent;
  const decimals = from.split('.')[1]?.length ?? 0;
  chip.setPointerCapture(start.pointerId);
  chip.classList.add('is-scrubbing');
  const move = (event) => {
    const steps = Math.round((event.clientX - start.clientX) / PIXELS_PER_STEP);
    const value = Math.max(0, Number(from) + steps / 10 ** decimals).toFixed(decimals);
    if (value === chip.textContent) return;
    chip.textContent = value;
    const code = s.code();
    const number = numbersIn(code)[index];
    if (!number) return;
    s.write(code.slice(0, number.at) + value + code.slice(number.at + number.text.length), 'number');
    s.rerun();
  };
  const end = () => {
    chip.classList.remove('is-scrubbing');
    chip.removeEventListener('pointermove', move);
    chip.removeEventListener('lostpointercapture', end);
  };
  chip.addEventListener('pointermove', move);
  chip.addEventListener('lostpointercapture', end);
}
