// Fill the gap: ___ in the code, and words to tap that go into it. Typing works too.

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';
import { GAP } from '../checks.js';

export const gap = {
  render: ({ step, texts }) => `<p class="learn__note">${escapeHtml(texts.tapWord)}</p>
    <div class="learn__chips" translate="no">${step.words.map((word) => `<button class="learn__chip" data-word="${escapeHtml(word)}">${escapeHtml(word)}</button>`).join('')}</div>`,
  click(button, s) {
    const { word } = button.dataset;
    if (word === undefined) return false;
    const code = s.code();
    const at = code.indexOf(GAP);
    if (at >= 0) s.write(code.slice(0, at) + word + code.slice(at + GAP.length));
    return true;
  },
  check: () => ({ gaps: true }),
};
