// All the lessons, unit by unit. A lesson opens when the one before it is
// finished, and "jump ahead" opens any of them at once: nobody is ever locked out.

import { escapeHtml } from '../../interface/shared/scripts/dom.js';

export function isOpen(course, progress, lesson) {
  const i = course.lessons.indexOf(lesson);
  return i === 0 || progress.isFinished(course.lessons[i - 1].id) || progress.isOpened(lesson.id)
    || progress.isFinished(lesson.id) || progress.at?.lesson === lesson.id;
}

export function mapHtml(course, progress, t, { justFinished } = {}) {
  const row = (lesson) => {
    const isDone = progress.isFinished(lesson.id);
    const open = isOpen(course, progress, lesson);
    const state = isDone ? 'done' : open ? 'open' : 'closed';
    const action = open
      ? `<button class="button${isDone ? '' : ' button--solid'}" data-start="${lesson.id}">${escapeHtml(isDone ? t.again : t.open)}</button>`
      : `<button class="button" data-jump="${lesson.id}" title="${escapeHtml(t.jumpTip)}">${escapeHtml(t.jump)}</button>`;
    return `<li class="learn__lesson is-${state}">
      <span class="learn__state">${isDone ? `<i data-icon="done" aria-label="${escapeHtml(t.done)}"></i>` : open ? '' : `<i data-icon="locked" aria-label="${escapeHtml(t.notYet)}"></i>`}</span>
      <span class="learn__name">${escapeHtml(lesson.title)}<small>${escapeHtml(t.steps.replace('{n}', lesson.steps.length))}</small></span>
      ${action}</li>`;
  };
  return `<h2>${escapeHtml(t.title)}</h2>
    ${justFinished ? `<p class="learn__passed"><i data-icon="done"></i>${escapeHtml(t.lessonDone)}</p>` : t.intro}
    ${course.units.map((unit, n) => `
      <section class="learn__unit">
        <h3>${escapeHtml(t.unit.replace('{n}', n + 1))}: ${escapeHtml(unit.title)}</h3>
        <p>${escapeHtml(unit.about)}</p>
        <ol class="learn__lessons">${unit.lessons.map(row).join('')}</ol>
      </section>`).join('')}`;
}
