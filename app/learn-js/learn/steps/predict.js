// Guess first, then run it to see. Any guess is fine: the run says what really happens.

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';

export const predict = {
  render({ step, texts, state }) {
    return `<p class="learn__note">${escapeHtml(texts.pick)}</p>
      <div class="learn__choices">${step.choices.map((choice, i) => `<button class="button" data-choice="${i}" aria-pressed="${state.choice === i}">${escapeHtml(choice)}</button>`).join('')}</div>`;
  },
  click(button, s) {
    if (!button.dataset.choice) return false;
    s.state.choice = Number(button.dataset.choice);
    s.refresh();
    return true;
  },
  after({ step, texts, state }) {
    if (state.choice === undefined) return '';
    return state.choice === step.answer ? texts.guessedRight : texts.guessedOther.replace('{answer}', step.choices[step.answer]);
  },
};
