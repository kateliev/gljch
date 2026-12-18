// Search on a help page: the entries narrow down to what has every word typed.
// A page marks each entry with data-find="its words", and its headings with
// .reference h3 when a heading should go with its entries.

import { $, escapeHtml } from '../shared/scripts/dom.js';

export function searchBox(what, words) {
  return `<label class="help__search"><i data-icon="search"></i><input type="search" placeholder="${escapeHtml(what)}" aria-label="${escapeHtml(what)}" spellcheck="false" autocomplete="off"></label>
    <p class="help__none" hidden>${escapeHtml(words.nothing)}</p>`;
}

export const findText = (...parts) => escapeHtml(parts.filter(Boolean).join(' ').toLowerCase());

export function find(input) {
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
