// The help panel, built from content/ and from the commands themselves.

import { $, escapeHtml } from '../shared/scripts/dom.js';
import { drawIcons } from '../shared/icons/icons.js';
import { addResizing } from './resize.js';

const TABS = [['guide', 'guide'], ['reference', 'reference'], ['examples', 'examples']];
const COPIED_MS = 1500;

export function createHelp(panel, { guide, reference, examples, api }, { onLoad }) {
  panel.innerHTML = `
    <div class="help__grip" role="separator" aria-orientation="vertical" aria-label="Help width" title="Drag to resize, double-click for the usual width" tabindex="0"></div>
    <div class="help__tabs ears" role="tablist">
      ${TABS.map(([id, label]) => `<button class="ear" role="tab" id="tab-${id}" aria-controls="page-${id}" data-tab="${id}">${label}</button>`).join('')}
      <button class="ear ear--square help__close" data-close title="Close help (F1)" aria-label="Close help"><i data-icon="close"></i></button>
    </div>
    <div class="help__page">
      <div class="help__pages">
        <section role="tabpanel" id="page-guide" aria-labelledby="tab-guide">${guide}</section>
        <section role="tabpanel" id="page-reference" aria-labelledby="tab-reference">${referencePage(reference, api)}</section>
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

  function togglePeek(button) {
    const source = button.parentElement.nextElementSibling;
    source.hidden = !source.hidden;
    button.setAttribute('aria-expanded', !source.hidden);
  }

  // Every word typed must be somewhere in what an entry is about. Esc empties
  // the box first, and only an empty box lets Esc stop the program.
  panel.addEventListener('input', ({ target }) => {
    if (target.matches('.help__search input')) find(target);
  });
  panel.addEventListener('keydown', (event) => {
    const { target } = event;
    if (event.key !== 'Escape' || !target.matches('.help__search input') || !target.value) return;
    event.stopPropagation();
    target.value = '';
    find(target);
  });

  panel.addEventListener('click', ({ target }) => {
    const button = target.closest('button');
    if (!button) return;
    const { tab, load, copy: copyId } = button.dataset;
    if (tab) showTab(tab);
    else if (load) onLoad(examples[load]);
    else if (copyId) copy(button, examples[copyId].code);
    else if ('peek' in button.dataset) togglePeek(button);
    else toggle(false);
  });

  showTab('guide');
  return { toggle };
}

function find(input) {
  const page = input.closest('section');
  const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
  let found = 0;
  for (const entry of page.querySelectorAll('[data-find]')) {
    entry.hidden = !words.every((word) => entry.dataset.find.includes(word));
    if (!entry.hidden) found++;
  }
  for (const heading of page.querySelectorAll('.reference h3')) {
    let entry = heading.nextElementSibling;
    let isEmpty = true;
    for (; entry && entry.tagName !== 'H3'; entry = entry.nextElementSibling) if (!entry.hidden) isEmpty = false;
    heading.hidden = isEmpty;
  }
  $('.help__none', page).hidden = found > 0;
}

function searchBox(what) {
  return `<label class="help__search"><i data-icon="search"></i><input type="search" placeholder="search ${what}" aria-label="Search ${what}" spellcheck="false" autocomplete="off"></label>
    <p class="help__none" hidden>Nothing matches. Fewer letters, or another word?</p>`;
}

const findText = (...parts) => escapeHtml(parts.join(' ').toLowerCase());

// The command as it is written in api/, always the real thing. Only the command
// itself: the helpers it calls are one level too deep.
function sourceOf(name, api) {
  const path = name.split('.');
  const key = path.pop();
  const group = path.length ? api[path[0]] : api;
  const { get, value } = Object.getOwnPropertyDescriptor(group, key) ?? Object.getOwnPropertyDescriptor(api.values, key) ?? {};
  const command = get ?? value;
  return typeof command === 'function' ? String(command) : null;
}

function referencePage(records, api) {
  const groups = new Map();
  for (const record of records) {
    if (!groups.has(record.group)) groups.set(record.group, []);
    groups.get(record.group).push(record);
  }
  const row = ({ name, signature, summary, group }) => {
    const source = sourceOf(name, api);
    return `<div class="reference__row" data-find="${findText(signature, summary, group)}">`
      + `<code>${escapeHtml(signature)}</code><span>${escapeHtml(summary)}${source ? ` <button class="peek" data-peek aria-expanded="false" aria-label="Peek inside ${escapeHtml(name)}">peek</button>` : ''}</span>`
      + (source ? `<div class="listing" hidden><pre>${escapeHtml(source)}</pre></div>` : '')
      + '</div>';
  };
  const rows = [...groups].map(([group, list]) => `<h3>${escapeHtml(group)}</h3>${list.map(row).join('')}`);
  return `<h2>Reference</h2>
    <p>Every command is a plain JS function. Arguments in [brackets] are optional.</p>
    <p>No magic: press <b>peek</b> to see how a command is made. Somebody wrote it, and you can write your own. In there, <code>state</code> remembers your colour, size and canvas, and <code>autoPresent()</code> puts the picture on the screen.</p>
    ${searchBox('commands')}
    <div class="reference">${rows.join('')}</div>`;
}

function examplesPage(examples) {
  return `<h2>Examples</h2>
    <p>Load one, run it, then change a number and run it again. That's the whole method.</p>
    ${searchBox('examples and their code')}
    ${examples.map(({ title, note, code }, i) => `
      <article class="example" data-find="${findText(title, note, code)}">
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(note)}</p>
        <div class="listing"><pre>${escapeHtml(code)}</pre></div>
        <div class="button-row">
          <button class="button button--solid" data-load="${i}"><i data-icon="load"></i>load</button>
          <button class="button" data-copy="${i}"><i data-icon="copy"></i><span class="button__label">copy</span></button>
        </div>
      </article>`).join('')}`;
}
