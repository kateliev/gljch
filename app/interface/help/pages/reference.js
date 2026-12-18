// Every command, from api/reference.json, each with the source of the real thing.

import { escapeHtml } from '../../shared/scripts/dom.js';
import { findText, searchBox } from '../search.js';

export const reference = {
  id: 'reference',
  render: ({ reference: records }, { api, words }) => referencePage(records, api, words),
  click(button) {
    if (!('peek' in button.dataset)) return false;
    const source = button.parentElement.nextElementSibling;
    source.hidden = !source.hidden;
    button.setAttribute('aria-expanded', !source.hidden);
    return true;
  },
};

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
    return `<div class="reference__row" data-name="${escapeHtml(name)}" data-find="${findText(signature, summary, group, english)}">`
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
