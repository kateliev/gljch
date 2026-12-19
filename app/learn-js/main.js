// learn-js: gljch, the same machine and the same page, with lessons in the help's
// place. Everything that is not about learning comes from gljch as it is, so
// whatever changes there changes here too.

import { startGljch } from '../gljch/index.js';
import { reference } from '../interface/help/pages/reference.js';
import { loadCourse } from './content/index.js';
import { createProgress } from './learn/progress.js';
import { createLearn } from './learn/page.js';
import { createLearners } from './learners/store.js';
import { createWho } from './learners/who.js';
import { createWords } from './words.js';
import { knowing } from './known.js';

const course = await loadCourse();
const [first] = course.lessons;

// Each learner on this machine has their own progress and tabs.
const learners = createLearners();
const keys = learners.keys();
const progress = createProgress(keys.progress);

await startGljch({
  worker: new URL('./worker.js', import.meta.url),
  tabsKey: keys.tabs,
  share: false,
  pages: [createLearn(course, progress), createWords(course.words), knowing(reference, progress)],
  words: course.texts, // English for now: the languages come later
  first: { file: `${first.id}.js`, code: first.steps[0].code },
  openHelp: true,
});
createWho(learners, { texts: course.texts.learners }).mount(document.querySelector('#help'));
