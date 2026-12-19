// Who's coding: a person tab in the learn panel, next to the globe, with the
// learners on this machine in a list under it, the way the languages are. Picking
// somebody else loads the page again as them. Adding somebody, or changing a name
// or a pattern, happens in a small window.

import { $, escapeHtml } from '../../interface/shared/scripts/dom.js';
import { drawIcons } from '../../interface/shared/icons/icons.js';
import { createWindow } from '../../interface/shared/scripts/window.js';
import { avatar, seedUnlike } from './avatar.js';
import { newSeed } from './store.js';

// texts(): learn.json's learners, in the language the panel speaks now
export function createWho(learners, { texts }) {
  const nameOf = (learner) => learner.name || texts().noName;
  const isNow = (learner) => learner.id === learners.current.id;
  let ear = null;
  let menu = null;

  // --- the list under the person tab

  function fillMenu() {
    menu.innerHTML = `${learners.all.map((learner) => `
      <button class="button" data-learner="${learner.id}" aria-pressed="${isNow(learner)}">${avatar(learner.seed)}<span>${escapeHtml(nameOf(learner))}</span></button>`).join('')}
      <button class="button" data-change><i data-icon="edit"></i><span>${escapeHtml(texts().change)}</span></button>
      <button class="button" data-add><i data-icon="person-add"></i><span>${escapeHtml(texts().add)}</span></button>`;
    drawIcons(menu);
    menu.setAttribute('aria-label', texts().title);
    const label = texts().ear.replace('{name}', nameOf(learners.current));
    ear.title = label;
    ear.setAttribute('aria-label', label);
  }

  function toggleMenu(open = menu.hidden) {
    menu.hidden = !open;
    ear.setAttribute('aria-expanded', open);
    if (!open) return;
    menu.style.left = `${ear.offsetLeft}px`;
    $('[aria-pressed="true"]', menu)?.focus();
  }

  function pick(id) {
    const isSame = id === learners.current.id;
    learners.choose(id);
    if (isSame) return ear.focus();
    location.reload(); // their tabs and progress are saved on the way out
  }

  // --- the window for a name and a pattern

  const panel = document.createElement('section');
  panel.className = 'who';
  panel.hidden = true;
  panel.setAttribute('aria-labelledby', 'who-title');
  document.body.append(panel);
  const win = createWindow(panel, { maxWidth: 416 });
  let editing = null; // { id, name, seed }, id null for somebody new

  function openForm(learner) {
    editing = learner
      ? { ...learner }
      : { id: null, name: '', seed: seedUnlike(learners.all.map(({ seed }) => seed), newSeed) };
    const isNew = !editing.id;
    panel.innerHTML = `
      <div class="window__head">
        <b id="who-title">${escapeHtml(isNew ? texts().add : texts().change)}</b>
        <button class="button button--icon" data-cancel title="${escapeHtml(texts().close)}" aria-label="${escapeHtml(texts().close)}"><i data-icon="close"></i></button>
      </div>
      <form class="window__body who__form">
        <div class="who__field">
          <label for="who-name">${escapeHtml(texts().name)}</label>
          <div class="who__name">
            <button type="button" class="button button--icon who__face" data-shuffle title="${escapeHtml(texts().another)}" aria-label="${escapeHtml(texts().another)}">${avatar(editing.seed)}</button>
            <input class="who__input" id="who-name" name="name" maxlength="24" autocomplete="off" spellcheck="false" required value="${escapeHtml(editing.name)}" placeholder="${escapeHtml(texts().namePlaceholder)}">
          </div>
        </div>
        <div class="button-row">
          ${isNew ? '' : `<button type="button" class="button" data-remove><i data-icon="remove"></i><span class="button__label">${escapeHtml(texts().remove)}</span></button>`}
          <span class="who__space"></span>
          <button type="button" class="button" data-cancel>${escapeHtml(texts().cancel)}</button>
          <button class="button button--solid">${escapeHtml(isNew ? texts().start : texts().save)}</button>
        </div>
      </form>`;
    drawIcons(panel);
    win.open();
    $('.who__input', panel).focus();
  }

  function closeForm() {
    editing = null;
    win.close();
    ear.focus();
  }

  function save(name) {
    if (!editing.id) return pick(learners.add(name, editing.seed).id);
    learners.change(editing.id, { name, seed: editing.seed });
    fillMenu();
    closeForm();
  }

  // Their progress and programs go. The one learning now has them saved once more
  // on the way out, so they are taken away again after that.
  function remove() {
    const learner = learners.all.find(({ id }) => id === editing.id);
    if (!confirm(texts().removeAsk.replace('{name}', nameOf(learner)))) return;
    const keys = Object.values(learners.keys(learner));
    const wasNow = isNow(learner);
    learners.remove(learner.id);
    if (!wasNow) {
      fillMenu();
      return closeForm();
    }
    addEventListener('pagehide', () => keys.forEach((key) => localStorage.removeItem(key)));
    location.reload();
  }

  panel.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if ('cancel' in button.dataset) closeForm();
    else if ('remove' in button.dataset) remove();
    else if ('shuffle' in button.dataset) {
      editing.seed = newSeed();
      $('.who__face svg', panel).outerHTML = avatar(editing.seed);
    }
  });
  panel.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = $('.who__input', panel).value.trim();
    if (name) save(name);
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation(); // or it stops the program, too
    closeForm();
  });

  return {
    // Into the learn panel, after the globe. With more than one learner, and
    // nobody picked yet in this tab, the list is open from the start.
    mount(help) {
      const globe = $('.help__language', help);
      ear = document.createElement('button');
      ear.className = 'ear ear--square who__ear';
      ear.setAttribute('aria-controls', 'who-menu');
      ear.setAttribute('aria-expanded', 'false');
      ear.innerHTML = '<i data-icon="person"></i>';
      globe.after(ear);
      menu = document.createElement('div');
      menu.className = 'help__languages who__menu shadow';
      menu.id = 'who-menu';
      menu.setAttribute('role', 'group');
      menu.hidden = true;
      globe.parentElement.append(menu); // after the languages, which the help finds first
      drawIcons(ear);
      fillMenu();
      new MutationObserver(fillMenu).observe(help, { attributes: true, attributeFilter: ['lang'] }); // in the panel's language

      ear.addEventListener('click', () => toggleMenu());
      menu.addEventListener('click', (event) => {
        const button = event.target.closest('button');
        if (!button) return;
        toggleMenu(false);
        if (button.dataset.learner) pick(button.dataset.learner);
        else if ('change' in button.dataset) openForm(learners.current);
        else if ('add' in button.dataset) openForm(null);
      });
      menu.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        toggleMenu(false);
        ear.focus();
      });
      addEventListener('pointerdown', ({ target }) => {
        if (!menu.hidden && !target.closest?.('.who__menu, .who__ear')) toggleMenu(false);
      }, { capture: true, passive: true });

      if (learners.needsAsking) { // once in a tab: whoever does not pick somebody else is who it was
        learners.choose(learners.current.id);
        if (!help.hidden) toggleMenu(true);
      }
    },
  };
}
