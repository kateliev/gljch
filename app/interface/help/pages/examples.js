// Whole programs to load into a tab, or to copy.

import { $, escapeHtml } from '../../shared/scripts/dom.js';
import { findText, searchBox } from '../search.js';

const COPIED_MS = 1500;

export const examples = {
  id: 'examples',
  render: ({ examples: list }, { words }) => examplesPage(list, words),
  click(button, { examples: list }, { words, actions }) {
    const { load, copy: index } = button.dataset;
    if (load) actions.onLoad(list[load]);
    else if (index) copy(button, list[index].code, words);
    else return false;
    return true;
  },
};

async function copy(button, code, words) {
  const shown = $('.button__label', button);
  try {
    await navigator.clipboard.writeText(code);
    shown.textContent = words.examples.copied;
  } catch {
    shown.textContent = words.examples.selectIt;
  }
  setTimeout(() => { shown.textContent = words.examples.copy; }, COPIED_MS);
}

function examplesPage(list, words) {
  const { title, intro, search, load, copy: copyIt } = words.examples;
  return `<h2>${escapeHtml(title)}</h2>
    ${intro}
    ${searchBox(search, words)}
    ${list.map(({ title: name, note, code, english }, i) => `
      <article class="example" data-find="${findText(name, note, code, english)}">
        <h3>${escapeHtml(name)}</h3>
        <p>${escapeHtml(note)}</p>
        <div class="listing" translate="no"><pre>${escapeHtml(code)}</pre></div>
        <div class="button-row">
          <button class="button button--solid" data-load="${i}"><i data-icon="load"></i>${escapeHtml(load)}</button>
          <button class="button" data-copy="${i}"><i data-icon="copy"></i><span class="button__label">${escapeHtml(copyIt)}</span></button>
        </div>
      </article>`).join('')}`;
}
