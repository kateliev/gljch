// The words tab: the words programmers use, each with a small program to try.

import { escapeHtml } from '../interface/shared/scripts/dom.js';
import { say } from './learn/lesson.js';

export function createWords({ title, intro, try: tryIt, words }) {
  return {
    id: 'words',
    render: () => `<h2>${escapeHtml(title)}</h2>
      ${intro}
      ${words.map(({ word, say: text, code }, i) => `
        <article class="learn__word">
          <h3 translate="no">${escapeHtml(word)}</h3>
          <p>${say(text)}</p>
          <div class="listing" translate="no"><pre>${escapeHtml(code)}</pre></div>
          <div class="button-row"><button class="button" data-try="${i}"><i data-icon="load"></i><span class="button__label">${escapeHtml(tryIt)}</span></button></div>
        </article>`).join('')}`,
    click(button, content, { actions }) {
      const { try: index } = button.dataset;
      if (index === undefined) return false;
      const { word, code } = words[index];
      actions.open({ file: `${word}.js`, code });
      return true;
    },
  };
}
