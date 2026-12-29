// Loads what learn-js teaches: the course (units, and the lessons in them, each a
// folder in lessons/ with its lesson.json and the code of its steps), the words,
// and the panel's texts. It is written in English first, in plain files like
// gljch's own content; a language puts its own words over it, see inLanguage().

const at = (path) => new URL(path, import.meta.url);
const text = async (path) => {
  const response = await fetch(at(path));
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.text();
};
const json = async (path) => JSON.parse(await text(path));

// A lesson: { id, title, introduces, grid, steps: [{ kind, say, code, … }] }, with
// grid: true when the lesson turns the rulers and grid on as it opens, and
// the code of its steps read in. A step without code keeps the code that is there.
// A step with `example` has the code of that example of gljch's, as it is there.
// `solution` is only for the tests: it is never shown.
const EXAMPLES = '../../interface/content/examples/';

async function loadLesson(id, folder = 'lessons') {
  const lesson = await json(`${folder}/${id}/lesson.json`);
  const codeOf = async ({ code, example }) => {
    if (example) return (await text(EXAMPLES + example)).trimEnd() + '\n';
    return code ? (await text(`${folder}/${id}/${code}`)).trimEnd() + '\n' : null;
  };
  const steps = await Promise.all(lesson.steps.map(async (step) => ({ ...step, code: await codeOf(step) })));
  return { ...lesson, id, steps };
}

// The basics: what a lesson takes for granted that school may not have taught yet,
// such as x and y, or minus numbers. They have a tab of their own in the panel
// (learn/basics.js), by topic. Each page is a lesson of its own, in basics/, with
// steps that mostly need no code (learn/steps/board.js and the rest), and
// { isBasic: true }. A lesson may name one or more ("basics": id, or [id, …]) to
// offer at its top.
const loadBasic = async (id) => ({ ...await loadLesson(id, 'basics'), isBasic: true });

// { units: [{ id, title, about, lessons: [lesson] }], lessons: [lesson],
//   topics: [{ id, title, pages: [basic] }], basics: [basic], words, texts }
export async function loadCourse() {
  const [course, words, texts] = await Promise.all([json('course.json'), json('words.json'), json('learn.json')]);
  const units = await Promise.all(course.units.map(async (unit) => ({
    ...unit,
    lessons: await Promise.all(unit.lessons.map((id) => loadLesson(id))),
  })));
  const topics = await Promise.all(course.basics.map(async (topic) => ({
    ...topic,
    pages: await Promise.all(topic.pages.map(loadBasic)),
  })));
  return { units, lessons: units.flatMap((unit) => unit.lessons), topics, basics: topics.flatMap((topic) => topic.pages), words, texts };
}

// The same course with a language's words over it. A language is a folder in
// languages/, named by its code as in gljch's own languages/index.js, with the
// same words and only the words:
//
//   learn.json          the panel's texts, like learn.json
//   course.json         { unit id: { title, about }, basics: { topic id: title } }
//   words.json          { title, intro, try, words: { "program": { word, say }, } }
//   lessons/<id>.json   { title, steps: [{ say, hints, choices }, ] }, the steps in
//                       the order of the lesson's own lesson.json
//   basics/<id>.json    the same for a page of the basics, with its about as well
//
// The code, the checks, the ids and the words in a gap are never translated: the
// code is the code, in every language, and so is what a text puts between
// backticks or "double quotes". What a language does not have stays English.
// The languages are listed here; the help's other languages leave the course in
// English. Shipped languages are checked by smoke_test.py.
export const LANGUAGES = ['bg'];

export async function inLanguage(course, code) {
  if (!LANGUAGES.includes(code)) return course;
  const folder = `languages/${code}/`;
  const or = (fallback) => () => fallback;
  const [texts, units, words, lessons, basics] = await Promise.all([
    json(`${folder}learn.json`).catch(or({})),
    json(`${folder}course.json`).catch(or({})),
    json(`${folder}words.json`).catch(or({})),
    Promise.all(course.lessons.map(({ id }) => json(`${folder}lessons/${id}.json`).catch(or({})))),
    Promise.all(course.basics.map(({ id }) => json(`${folder}basics/${id}.json`).catch(or({})))),
  ]);
  const own = Object.fromEntries(course.lessons.map(({ id }, i) => [id, lessons[i]]));
  const ownBasics = Object.fromEntries(course.basics.map(({ id }, i) => [id, basics[i]]));
  const lesson = (english, mine = own[english.id]) => ({
    ...wordsOver(english, { title: mine.title, about: mine.about }),
    steps: english.steps.map((step, i) => wordsOver(step, mine.steps?.[i] ?? {})),
  });
  const translated = course.units.map((unit) => ({
    ...wordsOver(unit, units[unit.id] ?? {}),
    lessons: unit.lessons.map((one) => lesson(one)),
  }));
  const topics = course.topics.map((topic) => ({
    ...topic,
    title: units.basics?.[topic.id] || topic.title,
    pages: topic.pages.map((page) => lesson(page, ownBasics[page.id])),
  }));
  return {
    units: translated,
    lessons: translated.flatMap((unit) => unit.lessons),
    topics,
    basics: topics.flatMap((topic) => topic.pages),
    words: {
      ...wordsOver(course.words, words),
      words: course.words.words.map((entry) => {
        const { word, say } = words.words?.[entry.word] ?? {};
        return { ...entry, term: word || entry.word, say: say || entry.say };
      }),
    },
    texts: over(course.texts, texts),
  };
}

// The texts of a step, a unit or the words tab: what the language has, if it is
// there. A list of choices only with as many as in English, or the answer moves.
const TEXTS = ['title', 'about', 'intro', 'try', 'say', 'hints', 'choices', 'groups', 'names', 'found', 'fix', 'head'];

function wordsOver(english, words) {
  const both = { ...english };
  for (const key of TEXTS) {
    const said = words[key];
    if (!(key in english) || !said?.length) continue;
    if (Array.isArray(english[key]) && (!Array.isArray(said) || said.length !== english[key].length)) continue;
    both[key] = said;
  }
  return both;
}

// English, with whatever the language has put over it, as deep as it goes.
function over(english, words) {
  const isGroup = (value) => value && typeof value === 'object';
  return Object.fromEntries(Object.entries(english).map(([key, value]) => [key,
    isGroup(value) ? over(value, isGroup(words[key]) ? words[key] : {}) : words[key] || value]));
}
