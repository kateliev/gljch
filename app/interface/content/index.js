// Loads everything a child reads: help, reference, examples. Content stays in
// plain files; nothing in here knows how it is shown.

const at = (path) => new URL(path, import.meta.url);
const text = async (path) => {
  const response = await fetch(at(path));
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.text();
};
const json = async (path) => JSON.parse(await text(path));

async function loadExamples() {
  const list = await json('examples/index.json');
  return Promise.all(list.map(async (example) => ({
    ...example,
    code: (await text(`examples/${example.file}`)).trimEnd(),
  })));
}

// In English, as it is written.
export async function loadContent() {
  const [guide, help, reference, examples, boot] = await Promise.all([
    text('help/guide.html'),
    json('help/help.json'),
    json('../../api/reference.json'),
    loadExamples(),
    text('boot.js'),
  ]);
  return { guide, help, reference, examples, boot, tips: {}, language: 'en' };
}

// The same content with a language's words over it: see languages/index.js.
// What a language does not have stays English. A translated entry keeps its
// English words in `english`, so that a search finds it either way.
export async function translate(content, language) {
  if (language === 'en') return content;
  const folder = `languages/${language}/`;
  const missing = (fallback) => () => fallback;
  const [guide, help, reference, examples, tips] = await Promise.all([
    text(`${folder}guide.html`).catch(missing(content.guide)),
    json(`${folder}help.json`).catch(missing({})),
    json(`${folder}reference.json`).catch(missing({})),
    json(`${folder}examples.json`).catch(missing({})),
    json(`${folder}tips.json`).catch(missing({})),
  ]);
  const { groups = {}, commands = {} } = reference;
  return {
    ...content,
    language,
    guide,
    help: over(content.help, help),
    reference: content.reference.map((record) => ({
      ...record,
      group: groups[record.group] ?? record.group,
      summary: commands[record.name] ?? record.summary,
      english: `${record.summary} ${record.group}`,
    })),
    examples: content.examples.map((example) => ({
      ...example,
      title: examples[example.file]?.title ?? example.title,
      note: examples[example.file]?.note ?? example.note, // never the code
      english: `${example.title} ${example.note}`,
    })),
    tips,
  };
}

// English, with whatever the language has put over it.
function over(english, words) {
  const isGroup = (value) => value && typeof value === 'object';
  return Object.fromEntries(Object.entries(english).map(([key, value]) => [key,
    isGroup(value) ? over(value, isGroup(words[key]) ? words[key] : {}) : words[key] ?? value]));
}
