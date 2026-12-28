// A step with no code, for the basics (content/basics/): sort things into groups.
// Each thing has a button for each group; the learner taps the group it is in.
// A wrong tap is marked, and says so, until it is put right. It passes itself
// when every thing is in its group.
//
// Its lesson.json fields:
//   groups  ["a number", "text"]: the names of the groups, which a language translates
//   items   [{ show: '"5"', group: 1 }, …]: what to sort, as code, and its group's number

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';

export const sort = {
  selfCheck: true,
  render({ step, state }) {
    state.picks ??= {};
    const rows = step.items.map((item, i) => {
      const picked = state.picks[i];
      const buttons = step.groups.map((group, g) => {
        const mark = picked === g ? (g === item.group ? ' is-right' : ' is-wrong') : '';
        return `<button class="button learn__group${mark}" data-item="${i}" data-group="${g}">${escapeHtml(group)}</button>`;
      }).join('');
      return `<div class="learn__sort-row"><code translate="no">${escapeHtml(item.show)}</code><span class="learn__groups">${buttons}</span></div>`;
    }).join('');
    return `<div class="learn__sort">${rows}</div>`;
  },
  status({ step, state, texts }) {
    const wrong = step.items.findIndex((item, i) => state.picks[i] !== undefined && state.picks[i] !== item.group);
    if (wrong < 0) return texts.sortHelp;
    return texts.sortWrong.replace('{item}', step.items[wrong].show).replace('{group}', step.groups[state.picks[wrong]]);
  },
  click(button, s) {
    if (button.dataset.group === undefined) return false;
    const { step, state } = s;
    state.picks[Number(button.dataset.item)] = Number(button.dataset.group);
    const isAll = step.items.every((item, i) => state.picks[i] === item.group);
    if (isAll && !s.isPassed) s.pass();
    else s.refresh();
    return true;
  },
};
