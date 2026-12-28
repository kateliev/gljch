// Guess first, then run it to see. Any guess is fine: the run says what really happens.

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';
import { choiceButtons } from './choices.js';

export const predict = {
  render({ step, texts, state, seed }) {
    return `<p class="learn__note">${escapeHtml(texts.pick)}</p>
      <div class="learn__choices">${choiceButtons({ step, state, seed })}</div>`;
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
