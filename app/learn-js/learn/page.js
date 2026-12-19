// The learn tab of the panel: the map of the lessons, or the lesson that is open.
// The course comes with the panel's words (help.words.course), in its language.

import { $ } from '../../interface/shared/scripts/dom.js';
import { drawIcons } from '../../interface/shared/icons/icons.js';
import { createLesson } from './lesson.js';
import { mapHtml } from './map.js';

export function createLearn(progress) {
  let help = null; // what the panel gives its pages: { api, words, actions }
  let section = null;
  let inLesson = false;
  let justFinished = false;
  const course = () => help.words.course;
  const find = (id) => course().lessons.find((lesson) => lesson.id === id);

  const html = () => (inLesson ? lesson.html() : mapHtml(course(), progress, help.words.learn, { justFinished }));

  function refresh() {
    if (!section) return;
    section.innerHTML = html();
    drawIcons(section);
  }

  function update() {
    if (!section || !inLesson) return;
    for (const [selector, part] of Object.entries(lesson.parts())) {
      const element = $(selector, section);
      if (element) element.innerHTML = part;
    }
    drawIcons(section);
  }

  const lesson = createLesson({ progress, help: () => help, find, refresh, update });

  function open(id, at = 0) {
    inLesson = true;
    justFinished = false;
    lesson.open(id, at);
    section.closest('.help__pages').scrollTop = 0;
  }

  return {
    id: 'learn',
    render(content, given) {
      help = given;
      return html();
    },
    mount(where, given) {
      section = where;
      help = given;
      const { on } = help.actions;
      on('run', lesson.onRun);
      on('trace', lesson.onTrace);
      on('end', lesson.onEnd);
      section.addEventListener('pointerdown', (event) => { if (inLesson) lesson.pointer(event); });
      section.addEventListener('keydown', (event) => { if (inLesson) lesson.key(event); });
      const { at } = progress; // back where they were, with their own code still in its tab
      if (at && find(at.lesson)) {
        inLesson = true;
        lesson.open(at.lesson, at.step, { putIn: false });
      }
    },
    click(button) {
      const { start, jump } = button.dataset;
      if (start) open(start, progress.at?.lesson === start && !progress.isFinished(start) ? progress.at.step : 0);
      else if (jump) { progress.open(jump); open(jump); }
      else if ('map' in button.dataset) { inLesson = false; refresh(); }
      else if ('finish' in button.dataset) {
        progress.finish(lesson.lesson.id);
        progress.at = null;
        inLesson = false;
        justFinished = true;
        refresh();
      } else return inLesson && lesson.click(button);
      return true;
    },
  };
}
