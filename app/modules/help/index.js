// The help panel, built from content/.

import { $, escapeHtml } from '../../shared/scripts/dom.js';
import { drawIcons } from '../../shared/icons/icons.js';
import { addResizing } from './resize.js';

const TABS = [['guide', 'guide'], ['reference', 'reference'], ['examples', 'examples']];
const COPIED_MS = 1500;

export function createHelp(panel, { guide, reference, examples }, { onLoad }) {
  panel.innerHTML = `
    <div class="help__grip" role="separator" aria-orientation="vertical" aria-label="Help width" title="Drag to resize, double-click for the usual width" tabindex="0"></div>
    <div class="help__tabs ears" role="tablist">
      ${TABS.map(([id, label]) => `<button class="ear" role="tab" id="tab-${id}" aria-controls="page-${id}" data-tab="${id}">${label}</button>`).join('')}
      <button class="ear ear--square help__close" data-close title="Close help (F1)" aria-label="Close help"><i data-icon="close"></i></button>
    </div>
    <div class="help__page">
      <div class="help__pages">
        <section role="tabpanel" id="page-guide" aria-labelledby="tab-guide">${guide}</section>
        <section role="tabpanel" id="page-reference" aria-labelledby="tab-reference">${referencePage(reference)}</section>
        <section role="tabpanel" id="page-examples" aria-labelledby="tab-examples">${examplesPage(examples)}</section>
      </div>
    </div>`;
  drawIcons(panel);
  addResizing($('.help__grip', panel));

  function showTab(id) {
    for (const [tab] of TABS) {
      $(`#tab-${tab}`, panel).setAttribute('aria-selected', tab === id);
      $(`#tab-${tab}`, panel).classList.toggle('is-open', tab === id);
      $(`#page-${tab}`, panel).hidden = tab !== id;
    }
    $('.help__pages', panel).scrollTop = 0;
  }

  function toggle(open = panel.hidden) {
    panel.hidden = !open;
    document.body.classList.toggle('is-help-open', open);
  }

  async function copy(button, code) {
    const label = $('.button__label', button);
    try {
      await navigator.clipboard.writeText(code);
      label.textContent = 'copied';
    } catch {
      label.textContent = 'select it';
    }
    setTimeout(() => { label.textContent = 'copy'; }, COPIED_MS);
  }

  panel.addEventListener('click', ({ target }) => {
    const button = target.closest('button');
    if (!button) return;
    const { tab, load, copy: copyId } = button.dataset;
    if (tab) showTab(tab);
    else if (load) onLoad(examples[load]);
    else if (copyId) copy(button, examples[copyId].code);
    else toggle(false);
  });

  showTab('guide');
  return { toggle };
}

function referencePage(records) {
  const groups = new Map();
  for (const record of records) {
    if (!groups.has(record.group)) groups.set(record.group, []);
    groups.get(record.group).push(record);
  }
  const rows = [...groups].map(([group, list]) => `<h3>${escapeHtml(group)}</h3>` + list.map((record) =>
    `<code>${escapeHtml(record.signature)}</code><span>${escapeHtml(record.summary)}</span>`).join(''));
  return `<h2>Reference</h2>
    <p>Every command is a plain JS function. Arguments in [brackets] are optional.</p>
    <div class="reference">${rows.join('')}</div>`;
}

function examplesPage(examples) {
  return `<h2>Examples</h2>
    <p>Load one, run it, then change a number and run it again. That's the whole method.</p>
    ${examples.map(({ title, note, code }, i) => `
      <article class="example">
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(note)}</p>
        <div class="listing"><pre>${escapeHtml(code)}</pre></div>
        <div class="button-row">
          <button class="button button--solid" data-load="${i}"><i data-icon="load"></i>load</button>
          <button class="button" data-copy="${i}"><i data-icon="copy"></i><span class="button__label">copy</span></button>
        </div>
      </article>`).join('')}`;
}
