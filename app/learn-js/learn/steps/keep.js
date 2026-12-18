// A program worth keeping: save it as a file, or put it in gljch itself, in a tab
// of its own, where it is the next time gljch opens. The step is done by either.

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';
import { read, write } from '../../../interface/tabs/storage.js';

const GLJCH = '../play-js/';

export const keep = {
  start: () => null, // what they made stays
  render({ texts, state }) {
    return `<div class="button-row learn__keep">
        <button class="button" data-keep="save"><i data-icon="save"></i><span class="button__label">${escapeHtml(texts.save)}</span></button>
        <button class="button" data-keep="gljch"><i data-icon="out"></i><span class="button__label">${escapeHtml(texts.toGljch)}</span></button>
      </div>
      ${state.isInGljch ? `<p class="learn__passed"><i data-icon="done"></i>${escapeHtml(texts.inGljch)} <a href="${GLJCH}">${escapeHtml(texts.goGljch)}</a></p>` : ''}`;
  },
  click(button, s) {
    const how = button.dataset.keep;
    if (!how) return false;
    const { current } = s.actions;
    if (!current) return true;
    if (how === 'save') s.actions.save();
    else {
      addToGljch(current);
      s.state.isInGljch = true;
    }
    s.pass();
    return true;
  },
};

// Into gljch's remembered tabs, in front. gljch reads them when it opens.
function addToGljch({ name, code }) {
  const tabs = read() ?? { active: 0, programs: [] };
  const names = new Set(tabs.programs.map((program) => program.name));
  const base = name.replace(/\.js$/, '');
  let free = `${base}.js`;
  for (let n = 2; names.has(free); n++) free = `${base}-${n}.js`;
  tabs.programs.push({ name: free, code, saved: '', isSample: false });
  tabs.active = tabs.programs.length - 1;
  write(undefined, tabs);
}
