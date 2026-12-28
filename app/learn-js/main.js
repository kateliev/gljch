// learn-js: gljch, the same machine and the same page, with lessons in the help's
// place. Everything that is not about learning comes from gljch as it is, so
// whatever changes there changes here too.

import { startGljch } from '../gljch/index.js';
import { reference } from '../interface/help/pages/reference.js';
import { LANGUAGES, inLanguage, loadCourse } from './content/index.js';
import { createProgress } from './learn/progress.js';
import { createLearn } from './learn/page.js';
import { createBasics } from './learn/basics.js';
import { createLearners } from './learners/store.js';
import { createWho } from './learners/who.js';
import { createWords } from './words.js';
import { knowing } from './known.js';

const course = await loadCourse();
const [first] = course.lessons;

// The course in each language the panel has spoken, kept: switching back is at once.
const said = new Map([['en', course]]);
async function courseIn(code) {
  if (!said.has(code)) said.set(code, await inLanguage(course, code));
  return said.get(code);
}

// Each learner on this machine has their own progress and tabs.
const learners = createLearners();
const keys = learners.keys();
const progress = createProgress(keys.progress);
const basics = createBasics(progress);

await startGljch({
  worker: new URL('./worker.js', import.meta.url),
  tabsKey: keys.tabs,
  share: false,
  pages: [createLearn(progress, basics), basics, createWords(), knowing(reference, progress)],
  words: async (code) => { // the panel's texts, and the course that its pages show
    const each = await courseIn(code);
    return { ...each.texts, course: each };
  },
  first: { file: `${first.id}.js`, code: first.steps[0].code },
  openHelp: true,
});
const help = document.querySelector('#help');
const texts = () => (said.get(help.lang) ?? course).texts;
createWho(learners, { texts: () => texts().learners }).mount(help);

// The help's languages that have no lessons yet are greyed, and say so. They can
// still be picked: the reference is in them.
function greyOut() {
  for (const button of help.querySelectorAll('[data-language]')) {
    const isNotYet = button.dataset.language !== 'en' && !LANGUAGES.includes(button.dataset.language);
    button.classList.toggle('is-not-yet', isNotYet);
    if (isNotYet) button.title = texts().notYet;
  }
}
greyOut();
new MutationObserver(greyOut).observe(help, { attributes: true, attributeFilter: ['lang'] }); // in the panel's language
