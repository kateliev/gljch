// Keys as numbers, because the shared memory holds nothing else. A letter is
// its Unicode number, and the keys that have a name come after all letters.

const NAMED = [
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'Backspace', 'Delete', 'Insert',
  'Home', 'End', 'PageUp', 'PageDown', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock',
];
const AFTER_LETTERS = 0x110000;

// 0 is a key we do not know.
export function keyToNumber(name) {
  const named = NAMED.findIndex((each) => each.toLowerCase() === name.toLowerCase());
  if (named >= 0) return AFTER_LETTERS + named;
  return [...name].length === 1 ? name.codePointAt(0) : 0;
}

export function numberToKey(number) {
  if (!number) return '';
  return NAMED[number - AFTER_LETTERS] ?? String.fromCodePoint(number);
}
