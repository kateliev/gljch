// Types the other half of brackets and quotes, and keeps the code indented.
//
// Someone who copies a program from paper types every character, the closing
// ones too. So a bracket that is already there is never typed a second time, and
// one that the code is missing is never doubled.
//
// beforeinput, not keydown: it works with every keyboard layout, and on phones.

import { PAIRS, findLooseBracket, textAround, tokenize } from '../../shared/scripts/javascript.js';
import { INDENT, lineStart, replace as replaceIn } from './edit.js';

const QUOTES = ['"', "'", '`'];
const CLOSERS = Object.values(PAIRS);

const isBalanced = (code) => !findLooseBracket(code);

export function addBrackets(input, { onNewLine }) {
  // Each says whether it did the job; if not, the browser does it as usual.
  const actions = { insertText: type, insertLineBreak: newLine, deleteContentBackward: erase };

  input.addEventListener('beforeinput', (event) => {
    if (event.isComposing || !Object.hasOwn(actions, event.inputType)) return;
    if (actions[event.inputType](event.data)) event.preventDefault();
  });

  function replace(from, to, text, cursor) {
    replaceIn(input, from, to, text, cursor);
    return true;
  }

  function moveTo(cursor) {
    input.setSelectionRange(cursor, cursor);
    return true;
  }

  function type(char) {
    const { value: code, selectionStart: at, selectionEnd } = input;
    if (at !== selectionEnd) return false;
    if (QUOTES.includes(char)) return typeQuote(char, code, at);
    if (!PAIRS[char] && !CLOSERS.includes(char)) return false;
    if (textAround(code, at)) return false;
    if (isBalanced(code.slice(0, at) + char + code.slice(at))) return false; // the very one that was missing
    if (CLOSERS.includes(char)) return stepOver(char, code, at);
    return hasRoom(code, at) && replace(at, at, char + PAIRS[char], at + 1);
  }

  function typeQuote(quote, code, at) {
    const around = textAround(code, at);
    if (around) {
      const isLast = at === around.at + around.text.length - 1;
      const isItsEnd = isLast && around.text[0] === quote && code[at] === quote && code[at - 1] !== '\\';
      return isItsEnd && moveTo(at + 1);
    }
    if (/[\p{L}\p{N}_$"'`]/u.test(code[at - 1] ?? '')) return false;
    return hasRoom(code, at) && replace(at, at, quote + quote, at + 1);
  }

  // Not right before a word: there, the other half belongs further on.
  function hasRoom(code, at) { return /^[\s)\]},;]?$/.test(code[at] ?? ''); }

  // The closing bracket may also wait below, where Enter put it.
  function stepOver(closer, code, at) {
    if (code[at] === closer) return moveTo(at + 1);
    const there = at + /^\s*/.exec(code.slice(at))[0].length;
    if (code[there] !== closer || !isBalanced(code)) return false;
    const here = lineStart(code, at);
    const below = lineStart(code, there);
    if (here === below || code.slice(here, at).trim()) return moveTo(there + 1);
    return replace(here, below, '', there + 1 - (below - here)); // without the empty line in between
  }

  function newLine() {
    const { value: code, selectionStart: from, selectionEnd: to } = input;
    const around = textAround(code, from);
    if (around && !around.text.startsWith('//')) return false;

    const start = lineStart(code, from);
    const indent = /^[ \t]*/.exec(code.slice(start, from))[0];
    const last = tokenize(code.slice(start, from)).findLast(({ kind }) => kind !== 'space' && kind !== 'comment');
    const closer = last?.kind === 'mark' ? PAIRS[last.text] : undefined;
    if (!indent && !closer) return false;

    const inside = `\n${indent}${closer ? INDENT : ''}`;
    const gap = /^[ \t]*/.exec(code.slice(to))[0].length;
    const isPair = closer && code[to + gap] === closer;
    replace(from, isPair ? to + gap : to, isPair ? `${inside}\n${indent}` : inside, from + inside.length);
    onNewLine();
    return true;
  }

  // Takes both halves, if there is nothing between them.
  function erase() {
    const { value: code, selectionStart: at, selectionEnd } = input;
    if (at !== selectionEnd || !at) return false;
    const before = code[at - 1];
    const around = textAround(code, at);
    const isPair = around
      ? QUOTES.includes(before) && around.text === before + before
      : PAIRS[before] !== undefined && PAIRS[before] === code[at];
    return isPair && replace(at - 1, at + 1, '', at - 1);
  }
}
