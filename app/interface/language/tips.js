// Tooltips in another language. Every part of the page writes its title=""
// in English, as always, and never hears about languages: this watches the
// whole page and puts the translation in place of each one it knows, also of
// those that come later or change. The English is the key, so a tooltip with no
// translation simply stays English.
//
// What translates its own tooltips (#help, from help.json) or shows live text
// and file names (translate="no") is left alone.

const english = new WeakMap(); // element: its tooltip as it was written
let words = {}; // English: translated
let watcher = null;

const skip = (element) => Boolean(element.closest('#help, [translate="no"]'));
const translated = (text) => words[text] || text;

export function translateTips(tips) {
  watcher ??= watch();
  look(watcher.takeRecords()); // before the words change, or they would be taken for English
  words = tips;
  for (const element of document.querySelectorAll('[title]')) {
    if (skip(element)) english.delete(element);
    else say(element, english.get(element) ?? element.title);
  }
}

function watch() {
  const observer = new MutationObserver(look);
  observer.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['title', 'translate'] });
  return observer;
}

function look(records) {
  for (const { type, target, addedNodes } of records) {
    if (type === 'attributes') take(target);
    else for (const node of addedNodes) if (node.nodeType === Node.ELEMENT_NODE) {
      take(node);
      for (const element of node.querySelectorAll('[title]')) take(element);
    }
  }
}

// A tooltip that is not the one put there last is new English.
function take(element) {
  if (!element.hasAttribute('title') || skip(element)) {
    english.delete(element);
    return;
  }
  const was = english.get(element);
  if (was !== undefined && element.title === translated(was)) return;
  say(element, element.title);
}

function say(element, text) {
  english.set(element, text);
  const said = translated(text);
  if (element.title !== said) element.title = said;
}
