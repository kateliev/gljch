// The words tab: the words programmers use, each with a small program to try. They
// come with the panel's words (help.words.course.words), in its language: a word
// that is said otherwise there has the English one beside it, as programmers say it.

import { escapeHtml } from '../interface/shared/scripts/dom.js';
import { say } from './learn/lesson.js';

export function createWords() {
  return {
    id: 'words',
    render: (content, help) => {
      const { title, intro, try: tryIt, words } = help.words.course.words;
      return `<h2>${escapeHtml(title)}</h2>
      ${intro}
      ${words.map(({ word, term = word, say: text, code }, i) => `
        <article class="learn__word">
          <h3${term === word ? ' translate="no"' : ''}>${escapeHtml(term)}${term === word ? '' : ` <small lang="en" translate="no">${escapeHtml(word)}</small>`}</h3>
          <p>${say(text)}</p>
          <div class="listing" translate="no"><pre>${escapeHtml(code)}</pre></div>
          <div class="button-row"><button class="button" data-try="${i}"><i data-icon="load"></i><span class="button__label">${escapeHtml(tryIt)}</span></button></div>
        </article>`).join('')}`;
    },
    click(button, content, { words: said, actions }) {
      const { try: index } = button.dataset;
      if (index === undefined) return false;
      const { word, code } = said.course.words.words[index]; // the file keeps the English word
      actions.open({ file: `${word}.js`, code });
      return true;
    },
  };
}
