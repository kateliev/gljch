// The basics tab of the panel: the fundamentals that programs lean on and school
// may not have taught yet, such as x and y, or minus numbers (content/index.js).
// Its contents are by topic, and every page is always open: nobody needs a lesson
// before it. A page opened from a lesson's link goes back there when it is done.
// The pages run on the same lessons as the learn tab (lesson.js), with a place of
// their own to come back to (progress.basic).

import { $, escapeHtml } from '../../interface/shared/scripts/dom.js';
import { drawIcons } from '../../interface/shared/icons/icons.js';
import { createLesson } from './lesson.js';

export function createBasics(progress) {
  let help = null; // what the panel gives its pages: { api, words, actions, tab }
  let section = null;
  let inPage = false;
  let justFinished = false;
  let cameFrom = null; // the tab a lesson's link came from, to go back to
  let tabBefore = null; // the editor tab that was in front before opening a basics page
  let openedTabs = []; // any cursor.js sample tabs opened while in this basics page
  const course = () => help.words.course;
  const find = (id) => course().basics.find((page) => page.id === id);

  const lesson = createLesson({
    progress, help: () => help, find, refresh, update,
    remember: (place) => { progress.basic = place; },
    returning: () => Boolean(cameFrom),
    onTab: (tab) => { openedTabs.push(tab); },
  });

  // The lessons that link to a page, by their titles
  const usedIn = (page) => course().lessons.filter((one) => [one.basics ?? []].flat().includes(page.id)).map((one) => one.title);

  function contents() {
    const t = help.words.learn;
    const row = (page) => {
      const isDone = progress.isFinished(page.id);
      const lessons = usedIn(page);
      return `<li class="learn__lesson is-${isDone ? 'done' : 'open'}">
        <span class="learn__state">${isDone ? `<i data-icon="done" aria-label="${escapeHtml(t.done)}"></i>` : ''}</span>
        <span class="learn__name">${escapeHtml(page.title)}<small>${escapeHtml(page.about ?? '')}</small>`
        + `${lessons.length ? `<small>${escapeHtml(t.usedIn.replace('{lessons}', lessons.join(', ')))}</small>` : ''}</span>
        <button class="button button--icon${isDone ? '' : ' button--solid'}" data-basic="${page.id}" title="${escapeHtml(isDone ? t.again : t.open)}"`
        + ` aria-label="${escapeHtml(isDone ? t.again : t.open)}"><i data-icon="${isDone ? 'again' : 'run'}"></i></button></li>`;
    };
    return `<h2>${escapeHtml(t.basicsTitle)}</h2>
      ${justFinished ? `<p class="learn__passed"><i data-icon="done"></i>${escapeHtml(t.basicDone)}</p>` : t.basicsIntro}
      ${course().topics.map((topic) => `
        <section class="learn__unit">
          <h3>${escapeHtml(topic.title)}</h3>
          <ol class="learn__lessons">${topic.pages.map(row).join('')}</ol>
        </section>`).join('')}`;
  }

  const html = () => (inPage ? lesson.html() : contents());

  function refresh() {
    if (!section) return;
    section.innerHTML = html();
    drawIcons(section);
  }

  function update() {
    if (!section || !inPage) return;
    for (const [selector, part] of Object.entries(lesson.parts())) {
      const element = $(selector, section);
      if (element) element.innerHTML = part;
    }
    drawIcons(section);
  }

  function leaveTabs() {
    if (tabBefore) help?.actions.select?.(tabBefore);
    for (const tab of openedTabs) help?.actions.dropSample?.(tab);
    tabBefore = null;
    openedTabs = [];
  }

  function open(id, at = 0) {
    if (!inPage) tabBefore = help?.actions.current ?? null;
    else {
      for (const tab of openedTabs) help?.actions.dropSample?.(tab);
      openedTabs = [];
    }
    inPage = true;
    justFinished = false;
    help.tab('basics');
    lesson.open(id, at, { putIn: false });
    section.closest('.help__pages').scrollTop = 0;
  }

  function toContents() {
    inPage = false;
    progress.basic = null;
    leaveTabs();
    refresh();
  }

  // Back to the lesson that linked here: the learn tab has kept it as it was.
  function goBack() {
    const tab = cameFrom;
    cameFrom = null;
    toContents();
    help.tab(tab);
  }

  return {
    id: 'basics',
    // From another tab: from: 'learn' to go back to it when the page is done.
    show(id, { from = null } = {}) {
      cameFrom = from;
      open(id);
    },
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
      on('place', (number) => { if (inPage && !section.hidden) lesson.onPlace(number); });
      section.addEventListener('pointerdown', (event) => { if (inPage) lesson.pointer(event); });
      section.addEventListener('keydown', (event) => { if (inPage) lesson.key(event); });
      const { basic } = progress; // back where they were, without going to the tab
      if (basic && find(basic.lesson)) {
        inPage = true;
        lesson.open(basic.lesson, basic.step, { putIn: false });
      }
    },
    click(button) {
      const { basic } = button.dataset;
      if (basic) { cameFrom = null; open(basic); }
      else if ('map' in button.dataset) { cameFrom = null; toContents(); }
      else if ('return' in button.dataset) goBack();
      else if ('finish' in button.dataset) {
        progress.finish(lesson.lesson.id);
        if (cameFrom) goBack();
        else {
          toContents();
          justFinished = true;
          refresh();
        }
      } else return inPage && lesson.click(button);
      return true;
    },
  };
}
