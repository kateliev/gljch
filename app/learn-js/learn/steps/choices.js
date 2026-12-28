// The answer buttons of a quiz. The choices are shown in a shuffled order, so the
// right one is not always in the same place. The order comes from the learner and
// the step (seed), so it stays the same when they come back. The buttons still
// carry the choice's place in the lesson, so `answer` and the translations do not
// change. A step with "keepOrder": true (numbers that go up, say) is not shuffled.

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';

// A small random number maker that gives the same numbers for the same text.
function randomFrom(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 2 ** 32;
  };
}

export function orderOf(count, seed) {
  const order = [...Array(count).keys()];
  const random = randomFrom(String(seed));
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function choiceButtons({ step, state, seed }) {
  const order = step.keepOrder ? [...step.choices.keys()] : orderOf(step.choices.length, seed);
  return order.map((i) => `<button class="button" data-choice="${i}" aria-pressed="${state.choice === i}">${escapeHtml(step.choices[i])}</button>`).join('');
}
