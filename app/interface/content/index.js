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

export async function loadContent() {
  const [guide, reference, examples, boot] = await Promise.all([
    text('help/guide.html'),
    json('../../api/reference.json'),
    loadExamples(),
    text('boot.js'),
  ]);
  return { guide, reference, examples, boot };
}
