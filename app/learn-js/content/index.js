// Loads what learn-js teaches: the course (units, and the lessons in them, each a
// folder in lessons/ with its lesson.json and the code of its steps), the words,
// and the panel's texts. Everything is English for now; it is plain files, like
// gljch's own content, so that languages can be put over it later.

const at = (path) => new URL(path, import.meta.url);
const text = async (path) => {
  const response = await fetch(at(path));
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.text();
};
const json = async (path) => JSON.parse(await text(path));

// A lesson: { id, title, introduces, steps: [{ kind, say, code, … }] }, with
// the code of its steps read in. A step without code keeps the code that is there.
// A step with `example` has the code of that example of gljch's, as it is there.
// `solution` is only for the tests: it is never shown.
const EXAMPLES = '../../interface/content/examples/';

async function loadLesson(id) {
  const lesson = await json(`lessons/${id}/lesson.json`);
  const codeOf = async ({ code, example }) => {
    if (example) return (await text(EXAMPLES + example)).trimEnd() + '\n';
    return code ? (await text(`lessons/${id}/${code}`)).trimEnd() + '\n' : null;
  };
  const steps = await Promise.all(lesson.steps.map(async (step) => ({ ...step, code: await codeOf(step) })));
  return { ...lesson, id, steps };
}

// { units: [{ id, title, about, lessons: [lesson] }], lessons: [lesson], words, texts }
export async function loadCourse() {
  const [course, words, texts] = await Promise.all([json('course.json'), json('words.json'), json('learn.json')]);
  const units = await Promise.all(course.units.map(async (unit) => ({ ...unit, lessons: await Promise.all(unit.lessons.map(loadLesson)) })));
  return { units, lessons: units.flatMap((unit) => unit.lessons), words, texts };
}
