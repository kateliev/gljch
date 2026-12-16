// The help panel, as in gljch (interface/help/), with its look and its
// resizing: a guide, the reference of every tag and CSS property, each with an
// example to put in the page, and whole examples to load.

import { $, escapeHtml } from '../interface/shared/scripts/dom.js';
import { addResizing } from '../interface/help/resize.js';
import { drawIcons } from './icons.js';

const TABS = ['guide', 'reference', 'examples'];
const COPIED_MS = 1500;

// content: { guide, reference: [{ name, group, signature, summary, example }],
// examples: [{ title, note, files: [{ name, code }] }] }
export function createHelp(panel, { guide, reference, examples }, { onInsert, onLoad }) {
  panel.innerHTML = `
    <div class="help__grip" role="separator" aria-orientation="vertical" tabindex="0" title="Drag to resize, double-click for the usual width" aria-label="Help width"></div>
    <div class="help__tabs ears" role="tablist">
      <button class="ear ear--square help__language" aria-controls="help-languages" aria-expanded="false" title="Language" aria-label="Language"><i data-icon="language"></i></button>
      ${TABS.map((id) => `<button class="ear" role="tab" id="tab-${id}" aria-controls="page-${id}" data-tab="${id}">${id}</button>`).join('')}
      <button class="ear ear--square help__close" data-close title="Close help (F1)" aria-label="Close help"><i data-icon="close"></i></button>
      <div class="help__languages shadow" id="help-languages" role="group" aria-label="Language" hidden>
        <button class="button" data-language="en" lang="en" aria-pressed="true">English</button>
      </div>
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
  const globe = $('.help__language', panel);
  const menu = $('.help__languages', panel);

  function showTab(id) {
    for (const tab of TABS) {
      $(`#tab-${tab}`, panel).setAttribute('aria-selected', tab === id);
      $(`#tab-${tab}`, panel).classList.toggle('is-open', tab === id);
      $(`#page-${tab}`, panel).hidden = tab !== id;
    }
    $('.help__pages', panel).scrollTop = 0;
  }

  function toggle(isOpen = panel.hidden) {
    panel.hidden = !isOpen;
    document.body.classList.toggle('is-help-open', isOpen);
    if (!isOpen) toggleLanguages(false);
  }

  function toggleLanguages(open = menu.hidden) {
    menu.hidden = !open;
    globe.setAttribute('aria-expanded', open);
  }

  addEventListener('pointerdown', ({ target }) => {
    if (!menu.hidden && !target.closest?.('.help__languages, .help__language')) toggleLanguages(false);
  }, { capture: true, passive: true });

  async function copy(button, code) {
    const shown = $('.button__label', button);
    try {
      await navigator.clipboard.writeText(code);
      shown.textContent = 'copied';
    } catch {
      shown.textContent = 'select it';
    }
    setTimeout(() => { shown.textContent = 'copy'; }, COPIED_MS);
  }

  function togglePeek(button) {
    const listing = button.closest('.reference__row').querySelector('.listing');
    listing.hidden = !listing.hidden;
    button.setAttribute('aria-expanded', !listing.hidden);
  }

  panel.addEventListener('input', ({ target }) => {
    if (target.matches('.help__search input')) find(target);
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!menu.hidden) {
      event.stopPropagation();
      toggleLanguages(false);
      globe.focus();
    } else if (event.target.matches('.help__search input') && event.target.value) {
      event.stopPropagation();
      event.target.value = '';
      find(event.target);
    }
  });

  panel.addEventListener('click', ({ target }) => {
    const button = target.closest('button');
    if (!button) return;
    const { tab, load, copy: copyId, insert, language } = button.dataset;
    if (button === globe) toggleLanguages();
    else if (language) toggleLanguages(false);
    else if (tab) showTab(tab);
    else if (insert) onInsert(reference[insert]);
    else if (load) onLoad(examples[load]);
    else if (copyId) copy(button, examples[copyId].files[0].code);
    else if ('peek' in button.dataset) togglePeek(button);
    else if ('close' in button.dataset) toggle(false);
  });

  showTab('guide');
  return { toggle, showTab, get isOpen() { return !panel.hidden; } };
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
  return `<label class="help__search"><i data-icon="search"></i><input type="search" placeholder="${escapeHtml(what)}" aria-label="${escapeHtml(what)}" spellcheck="false" autocomplete="off"></label>
    <p class="help__none" hidden>Nothing matches. Fewer letters, or another word?</p>`;
}

const findText = (...parts) => escapeHtml(parts.filter(Boolean).join(' ').toLowerCase());

function referencePage(records) {
  const groups = new Map();
  records.forEach((record, i) => {
    if (!groups.has(record.group)) groups.set(record.group, []);
    groups.get(record.group).push({ ...record, i });
  });
  const row = ({ name, signature, summary, example, group, i }) => `<div class="reference__row" data-find="${findText(name, signature, summary, group)}">`
    + `<code translate="no">${escapeHtml(signature)}</code><span>${escapeHtml(summary)}`
    + (example ? ` <button class="peek" data-peek aria-expanded="false" aria-label="Example of ${escapeHtml(name)}">example</button>`
      + ` <button class="peek" data-insert="${i}" aria-label="Put an example of ${escapeHtml(name)} in the page">insert</button>` : '')
    + '</span>'
    + (example ? `<div class="listing" translate="no" hidden><pre>${escapeHtml(example)}</pre></div>` : '')
    + '</div>';
  return `<h2>Reference</h2>
    <p>Every tag and every bit of CSS that play-html knows. <b>example</b> shows one, and <b>insert</b> puts it in your page where the cursor is.</p>
    ${searchBox('search tags and CSS')}
    <div class="reference">${[...groups].map(([group, list]) => `<h3>${escapeHtml(group)}</h3>${list.map(row).join('')}`).join('')}</div>`;
}

function examplesPage(examples) {
  return `<h2>Examples</h2>
    <p>Load one, then change it: the page follows every letter. Some are a few pages, and each page gets a tab.</p>
    ${searchBox('search examples and their code')}
    ${examples.map(({ title, note, files }, i) => `
      <article class="example" data-find="${findText(title, note, ...files.map(({ name, code }) => `${name} ${code}`))}">
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(note)}</p>
        ${files.length > 1 ? `<p class="example__files" translate="no">${files.map(({ name }) => escapeHtml(name)).join(' · ')}</p>` : ''}
        <div class="listing" translate="no"><pre>${escapeHtml(files[0].code)}</pre></div>
        <div class="button-row">
          <button class="button button--solid" data-load="${i}"><i data-icon="load"></i>load</button>
          <button class="button" data-copy="${i}"><i data-icon="copy"></i><span class="button__label">copy</span></button>
        </div>
      </article>`).join('')}`;
}
