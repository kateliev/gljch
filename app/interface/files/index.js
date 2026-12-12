// Saves a program as a .js file on the computer, and loads files back.

const MAX_BYTES = 1_000_000;

export function createFiles({ onLoad, onSave, onProblem }) {
  async function save(program) {
    const { code } = program; // what is saved now, whatever is typed meanwhile
    try {
      const name = window.showSaveFilePicker
        ? await saveWithDialog(program.name, code)
        : download(program.name, code);
      onSave(program, name, code);
    } catch (error) {
      if (error.name !== 'AbortError') onProblem(`could not save: ${error.message}`); // abort: changed their mind
    }
  }

  function load() {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.js,.txt';
    input.onchange = () => [...input.files].reduce((before, file) => before.then(() => read(file)), Promise.resolve());
    input.click();
  }

  async function read(file) {
    if (file.size > MAX_BYTES) return onProblem(`${file.name} is too big to be a program`);
    try {
      onLoad(file.name, (await file.text()).replaceAll('\r\n', '\n'));
    } catch (error) {
      onProblem(`could not load: ${error.message}`);
    }
  }

  return { save, load };
}

async function saveWithDialog(suggestedName, code) {
  const handle = await showSaveFilePicker({
    suggestedName,
    types: [{ description: 'gljch program', accept: { 'text/javascript': ['.js'] } }],
  });
  const file = await handle.createWritable();
  await file.write(code);
  await file.close();
  return handle.name;
}

// Firefox and Safari have no save dialog: the file goes to Downloads.
function download(name, code) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return name;
}
