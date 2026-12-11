// Saves the program as a .js file on the computer, and loads one back.

const DEFAULT_NAME = 'my-program.js';
const MAX_BYTES = 1_000_000;

export function createFiles({ getCode, onLoad, onSave, onProblem }) {
  let name = DEFAULT_NAME;

  async function save() {
    const code = getCode();
    try {
      if (window.showSaveFilePicker) await saveWithDialog(code);
      else download(code);
      onSave(name);
    } catch (error) {
      if (error.name !== 'AbortError') onProblem(`could not save: ${error.message}`); // abort: changed their mind
    }
  }

  async function saveWithDialog(code) {
    const handle = await showSaveFilePicker({
      suggestedName: name,
      types: [{ description: 'gljch program', accept: { 'text/javascript': ['.js'] } }],
    });
    const file = await handle.createWritable();
    await file.write(code);
    await file.close();
    name = handle.name;
  }

  // Firefox and Safari have no save dialog: the file goes to Downloads.
  function download(code) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function load() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.js,.txt';
    input.onchange = async () => {
      const [file] = input.files;
      if (!file) return;
      if (file.size > MAX_BYTES) return onProblem(`${file.name} is too big to be a program`);
      try {
        const code = (await file.text()).replaceAll('\r\n', '\n');
        name = file.name;
        onLoad(name, code);
      } catch (error) {
        onProblem(`could not load: ${error.message}`);
      }
    };
    input.click();
  }

  // Returns the name it really got: one that can be a file name.
  function rename(text) {
    const clean = text.replace(/[\\/:*?"<>|]/g, '').trim();
    if (clean) name = /\.\w+$/.test(clean) ? clean : `${clean}.js`;
    return name;
  }

  return { save, load, rename };
}
