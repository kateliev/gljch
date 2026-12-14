// Undo and redo for one text box. The browser has its own, but Chrome shares it
// between all the text boxes on the page: Ctrl+Z in one tab would undo what was
// typed in another.

const MAX_STEPS = 300;
const MAX_CHARS = 5_000_000; // cap retained undo string memory per tab
const PAUSE_MS = 600; // typing on without a pause is undone together, word by word; so is changing a number

export function addHistory(input) {
  let steps = [snapshot()];
  let totalChars = steps[0].text.length;
  let at = 0;
  let typedAt = -Infinity;
  let lastKind = null;

  function snapshot() {
    return { text: input.value, start: input.selectionStart, end: input.selectionEnd };
  }

  function record({ inputType, data, detail }) {
    const kind = detail || (inputType === 'insertText' && data?.trim() ? 'letter' : null);
    const now = performance.now();
    const isMore = kind && kind === lastKind && now - typedAt < PAUSE_MS;
    typedAt = now;
    lastKind = kind;

    while (steps.length > at + 1) totalChars -= steps.pop().text.length; // typing after an undo drops what could be redone
    const next = snapshot();
    if (isMore) {
      totalChars += next.text.length - steps[at].text.length;
      steps[at] = next;
    } else {
      steps.push(next);
      totalChars += next.text.length;
    }
    while (steps.length > MAX_STEPS || (steps.length > 2 && totalChars > MAX_CHARS)) {
      totalChars -= steps.shift().text.length;
    }
    at = steps.length - 1;
  }

  function go(step) {
    if (!steps[step]) return;
    at = step;
    lastKind = null;
    const { text, start, end } = steps[at];
    input.value = text;
    input.setSelectionRange(start, end);
    input.dispatchEvent(new CustomEvent('input', { detail: 'history' }));
    input.blur(); // coming back scrolls to the cursor
    input.focus();
  }

  const undo = () => go(at - 1);
  const redo = () => go(at + 1);

  input.addEventListener('input', (event) => {
    if (event.detail !== 'history') record(event);
  });

  input.addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    // .key for layouts that swap Z and Y, .code for ones without them (Cyrillic)
    const key = /^[a-z]$/i.test(event.key) ? event.key.toLowerCase() : event.code.replace('Key', '').toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    if (key === 'y' || event.shiftKey) redo();
    else undo();
  });

  // From the browser's menu
  input.addEventListener('beforeinput', (event) => {
    if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') return;
    event.preventDefault();
    if (event.inputType === 'historyUndo') undo();
    else redo();
  });
}
