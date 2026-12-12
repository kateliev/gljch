// Just enough JavaScript to read code while it is being typed: what is a
// comment, a string or a keyword, and which bracket has lost its other half. It
// never fails, however broken the code is, and it never changes any.

const KEYWORDS = new Set(`async await break case catch class const continue debugger default delete
  do else export extends false finally for function if import in instanceof let new null of return
  static super switch this throw true try typeof undefined var void while yield`.split(/\s+/));
const VALUES = new Set(['this', 'super', 'true', 'false', 'null', 'undefined']); // the keywords a division can follow

const RULES = [
  ['comment', /\/\/.*|\/\*[^]*?(?:\*\/|$)/y],
  ['string', /(["'])(?:\\[^]|(?!\1)[^\\\n])*\1?|`(?:\\[^]|[^`\\])*`?/y],
  ['number', /\d\w*(?:\.\d\w*)?|\.\d\w*/y],
  ['word', /[\p{L}\p{N}_$]+/uy],
  ['space', /\s+/y],
  ['regex', /\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/[a-z]*/y],
  ['mark', /[^]/y],
];

const CLOSED = /^(?:\/\*[^]*\*\/|(["'`])(?:\\[^]|[^\\])*\1)$/;

export const PAIRS = { '(': ')', '[': ']', '{': '}' };
const CLOSERS = Object.values(PAIRS);

export const isBracket = ({ kind, text }) => kind === 'mark' && (text in PAIRS || CLOSERS.includes(text));

// [{ kind, text, at }], which together are the whole code. Kinds: comment,
// string, number, keyword, word, space, regex, and mark for the rest.
export function tokenize(code) {
  const tokens = [];
  let before = null; // the last token that means something
  let at = 0;
  while (at < code.length) {
    for (let [kind, rule] of RULES) {
      if (kind === 'regex' && isValue(before)) continue; // a division, then
      rule.lastIndex = at;
      const text = rule.exec(code)?.[0];
      if (!text) continue;
      if (kind === 'word' && KEYWORDS.has(text) && before?.text !== '.') kind = 'keyword';
      const token = { kind, text, at };
      tokens.push(token);
      if (kind !== 'space' && kind !== 'comment') before = token;
      at += text.length;
      break;
    }
  }
  return tokens;
}

// Whether a token ends a value. After one, / divides and - subtracts.
export function isValue(token) {
  if (!token) return false;
  if (token.kind === 'mark') return CLOSERS.includes(token.text);
  return token.kind !== 'keyword' || VALUES.has(token.text);
}

// The string or comment around a place in the code, or null.
export function textAround(code, at) {
  return tokenize(code).find(({ kind, text, at: start }) => {
    if (kind !== 'string' && kind !== 'comment') return false;
    const end = start + text.length;
    return start < at && (at < end || (at === end && !CLOSED.test(text)));
  }) ?? null;
}

// The bracket at the cursor and its other half, as two tokens, or null. Between
// two brackets, the one before the cursor counts.
export function findPair(tokens, cursor) {
  const open = [];
  let pair = null;
  for (const token of tokens) {
    if (!isBracket(token)) continue;
    if (PAIRS[token.text]) {
      open.push(token);
      continue;
    }
    const opener = open.pop();
    if (PAIRS[opener?.text] !== token.text) break; // from here on, anything would be a guess
    const ends = [opener.at, token.at];
    if (ends.includes(cursor - 1)) return [opener, token];
    if (ends.includes(cursor)) pair = [opener, token];
  }
  return pair;
}

// The first bracket found to have no other half, as { text, at, line }, or null.
export function findLooseBracket(code) {
  const open = [];
  let loose = null;
  for (const token of tokenize(code)) {
    if (token.kind !== 'mark') continue;
    if (PAIRS[token.text]) {
      open.push(token);
    } else if (CLOSERS.includes(token.text)) {
      const opener = open.pop();
      if (PAIRS[opener?.text] === token.text) continue;
      loose = opener ?? token;
      break;
    }
  }
  loose ??= open.at(-1);
  return loose ? { ...loose, line: code.slice(0, loose.at).split('\n').length } : null;
}
