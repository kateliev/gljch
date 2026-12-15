// The help panel, built from content/ and from the commands themselves. It
// speaks the language it is given; the code in it is always the code.

import { $, escapeHtml } from '../shared/scripts/dom.js';
import { drawIcons } from '../shared/icons/icons.js';
import { addResizing } from './resize.js';

const TABS = ['guide', 'reference', 'examples'];
const COPIED_MS = 1500;

// content: from content/index.js, in one language. languages: [{ code, name }]
export function createHelp(panel, content, { api, languages }, { onLoad, onLanguage }) {
  panel.innerHTML = `
    <div class="help__grip" role="separator" aria-orientation="vertical" tabindex="0"></div>
    <div class="help__tabs ears" role="tablist">
      <button class="ear ear--square help__language" aria-controls="help-languages" aria-expanded="false"><i data-icon="language"></i></button>
      ${TABS.map((id) => `<button class="ear" role="tab" id="tab-${id}" aria-controls="page-${id}" data-tab="${id}"></button>`).join('')}
      <button class="ear ear--square help__close" data-close><i data-icon="close"></i></button>
      <div class="help__languages shadow" id="help-languages" role="group" hidden>
        ${languages.map(({ code, name }) => `<button class="button" data-language="${code}" lang="${code}">${escapeHtml(name)}</button>`).join('')}
      </div>
    </div>
    <div class="help__page">
      <div class="help__pages">
        ${TABS.map((id) => `<section role="tabpanel" id="page-${id}" aria-labelledby="tab-${id}"></section>`).join('')}
      </div>
    </div>`;
  drawIcons(panel);
  addResizing($('.help__grip', panel));
  let { examples, help: words } = content;
  let open = 'guide';

  function show(next) {
    ({ examples, help: words } = next);
    panel.lang = next.language;
    for (const button of panel.querySelectorAll('[data-language]')) button.setAttribute('aria-pressed', button.dataset.language === next.language);
    label($('.help__language', panel), { title: words.language, label: words.language });
    label($('.help__languages', panel), { label: words.language });
    label($('.help__grip', panel), words.grip);
    label($('.help__close', panel), words.close);
    for (const id of TABS) $(`#tab-${id}`, panel).textContent = words.tabs[id];
    $('#page-guide', panel).innerHTML = next.guide;
    $('#page-reference', panel).innerHTML = referencePage(next.reference, api, words);
    $('#page-examples', panel).innerHTML = examplesPage(examples, words);
    drawIcons(panel);
    showTab(open);
  }

  function showTab(id) {
    open = id;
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

  // The languages are in a bar under the globe, like the options on a phone. A
  // press anywhere else puts them away again.
  const globe = $('.help__language', panel);
  const menu = $('.help__languages', panel);

  function toggleLanguages(open = menu.hidden) {
    menu.hidden = !open;
    globe.setAttribute('aria-expanded', open);
    if (open) $('[aria-pressed="true"]', menu)?.focus();
  }

  addEventListener('pointerdown', ({ target }) => {
    if (!menu.hidden && !target.closest?.('.help__languages, .help__language')) toggleLanguages(false);
  }, { capture: true, passive: true });

  async function copy(button, code) {
    const shown = $('.button__label', button);
    try {
      await navigator.clipboard.writeText(code);
      shown.textContent = words.examples.copied;
    } catch {
      shown.textContent = words.examples.selectIt;
    }
    setTimeout(() => { shown.textContent = words.examples.copy; }, COPIED_MS);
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
    if (event.key === 'Escape' && !menu.hidden) {
      event.stopPropagation();
      toggleLanguages(false);
      globe.focus();
      return;
    }
    if (event.key !== 'Escape' || !target.matches('.help__search input') || !target.value) return;
    event.stopPropagation();
    target.value = '';
    find(target);
  });

  panel.addEventListener('click', ({ target }) => {
    const button = target.closest('button');
    if (!button) return;
    const { tab, load, copy: copyId, language } = button.dataset;
    if (button === globe) toggleLanguages();
    else if (language) {
      toggleLanguages(false);
      globe.focus();
      if (button.getAttribute('aria-pressed') !== 'true') onLanguage(language);
    } else if (tab) showTab(tab);
    else if (load) onLoad(examples[load]);
    else if (copyId) copy(button, examples[copyId].code);
    else if ('peek' in button.dataset) togglePeek(button);
    else toggle(false);
  });

  show(content);
  return { toggle, show };
}

function label(element, { title, label: name } = {}) {
  if (title) element.title = title;
  if (name) element.setAttribute('aria-label', name);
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

function searchBox(what, words) {
  return `<label class="help__search"><i data-icon="search"></i><input type="search" placeholder="${escapeHtml(what)}" aria-label="${escapeHtml(what)}" spellcheck="false" autocomplete="off"></label>
    <p class="help__none" hidden>${escapeHtml(words.nothing)}</p>`;
}

const findText = (...parts) => escapeHtml(parts.filter(Boolean).join(' ').toLowerCase());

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

// Code is never translated, so it is marked for the browser's translator too.
function referencePage(records, api, words) {
  const groups = new Map();
  for (const record of records) {
    if (!groups.has(record.group)) groups.set(record.group, []);
    groups.get(record.group).push(record);
  }
  const { peek, peekInside } = words.reference;
  const row = ({ name, signature, summary, group, english }) => {
    const source = sourceOf(name, api);
    const button = `<button class="peek" data-peek aria-expanded="false" aria-label="${escapeHtml(peekInside.replace('{name}', name))}">${escapeHtml(peek)}</button>`;
    return `<div class="reference__row" data-find="${findText(signature, summary, group, english)}">`
      + `<code translate="no">${escapeHtml(signature)}</code><span>${escapeHtml(summary)}${source ? ` ${button}` : ''}</span>`
      + (source ? `<div class="listing" translate="no" hidden><pre>${escapeHtml(source)}</pre></div>` : '')
      + '</div>';
  };
  const rows = [...groups].map(([group, list]) => `<h3>${escapeHtml(group)}</h3>${list.map(row).join('')}`);
  return `<h2>${escapeHtml(words.reference.title)}</h2>
    ${words.reference.intro}
    ${searchBox(words.reference.search, words)}
    <div class="reference">${rows.join('')}</div>`;
}

function examplesPage(examples, words) {
  const { title, intro, search, load, copy } = words.examples;
  return `<h2>${escapeHtml(title)}</h2>
    ${intro}
    ${searchBox(search, words)}
    ${examples.map(({ title: name, note, code, english }, i) => `
      <article class="example" data-find="${findText(name, note, code, english)}">
        <h3>${escapeHtml(name)}</h3>
        <p>${escapeHtml(note)}</p>
        <div class="listing" translate="no"><pre>${escapeHtml(code)}</pre></div>
        <div class="button-row">
          <button class="button button--solid" data-load="${i}"><i data-icon="load"></i>${escapeHtml(load)}</button>
          <button class="button" data-copy="${i}"><i data-icon="copy"></i><span class="button__label">${escapeHtml(copy)}</span></button>
        </div>
      </article>`).join('')}`;
}
