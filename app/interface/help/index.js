// The help panel, built from content/ and from the commands themselves. It
// speaks the language it is given; the code in it is always the code.
//
// What is in it comes in pages, one tab each, from pages/. A gljch page may
// give its own: { id, render(content, help) gives the HTML, click(button,
// content, help) says whether the button was its own, mount(section, help) is
// called once, when it is there }, where help is { api, words, actions, tab }:
// actions are what createHelp was given, and tab(id) shows that page's tab. The
// tab is named words.tabs[id].

import { $, escapeHtml } from '../shared/scripts/dom.js';
import { drawIcons } from '../shared/icons/icons.js';
import { addResizing } from './resize.js';
import { find } from './search.js';
import { guide } from './pages/guide.js';
import { reference } from './pages/reference.js';
import { examples } from './pages/examples.js';

const PAGES = [guide, reference, examples];

// content: from content/index.js, in one language. languages: [{ code, name }]
export function createHelp(panel, content, { api, languages, pages = PAGES }, actions) {
  const ids = pages.map(({ id }) => id);
  panel.innerHTML = `
    <div class="help__grip" role="separator" aria-orientation="vertical" tabindex="0"></div>
    <div class="help__tabs ears" role="tablist">
      <button class="ear ear--square help__language" aria-controls="help-languages" aria-expanded="false"><i data-icon="language"></i></button>
      ${ids.map((id) => `<button class="ear" role="tab" id="tab-${id}" aria-controls="page-${id}" data-tab="${id}"></button>`).join('')}
      <button class="ear ear--square help__close" data-close><i data-icon="close"></i></button>
      <div class="help__languages shadow" id="help-languages" role="group" hidden>
        ${languages.map(({ code, name }) => `<button class="button" data-language="${code}" lang="${code}">${escapeHtml(name)}</button>`).join('')}
      </div>
    </div>
    <div class="help__page">
      <div class="help__pages">
        ${ids.map((id) => `<section role="tabpanel" id="page-${id}" aria-labelledby="tab-${id}"></section>`).join('')}
      </div>
    </div>`;
  drawIcons(panel);
  addResizing($('.help__grip', panel));
  let shown = content;
  let words = content.help;
  let open = ids[0];
  const helpFor = () => ({ api, words, actions, tab: (id) => showTab(id) });

  function show(next) {
    shown = next;
    words = next.help;
    panel.lang = next.language;
    for (const button of panel.querySelectorAll('[data-language]')) button.setAttribute('aria-pressed', button.dataset.language === next.language);
    label($('.help__language', panel), { title: words.language, label: words.language });
    label($('.help__languages', panel), { label: words.language });
    label($('.help__grip', panel), words.grip);
    label($('.help__close', panel), words.close);
    for (const page of pages) {
      $(`#tab-${page.id}`, panel).textContent = words.tabs[page.id];
      $(`#page-${page.id}`, panel).innerHTML = page.render(next, helpFor());
    }
    drawIcons(panel);
    showTab(open);
  }

  function showTab(id) {
    open = id;
    for (const tab of ids) {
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
    const { tab, language } = button.dataset;
    if (button === globe) toggleLanguages();
    else if (language) {
      toggleLanguages(false);
      globe.focus();
      if (button.getAttribute('aria-pressed') !== 'true') actions.onLanguage(language);
    } else if (tab) showTab(tab);
    else if ('close' in button.dataset) toggle(false);
    else {
      const page = pages.find(({ id }) => button.closest(`#page-${id}`));
      page?.click?.(button, shown, helpFor());
    }
  });

  show(content);
  for (const page of pages) page.mount?.($(`#page-${page.id}`, panel), helpFor());
  return { toggle, show };
}

function label(element, { title, label: name } = {}) {
  if (title) element.title = title;
  if (name) element.setAttribute('aria-label', name);
}
