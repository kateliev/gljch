// An open dare: nothing checks it. The learner says when it is done.

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';

export const dare = {
  start: () => null, // the code that is there stays
  render: ({ texts, isPassed }) => (isPassed ? '' : `<div class="button-row"><button class="button" data-dare>${escapeHtml(texts.dareDone)}</button></div>`),
  click(button, s) {
    if (!('dare' in button.dataset)) return false;
    s.pass();
    return true;
  },
};
