// What a number in the code is for, when a command says so: an x (how far across
// from the left edge), a y (how far down from the top), a hue (a colour, as a
// place on the colour wheel, 0 to 360), ms (a time, in thousandths of a second)
// or a range (rnd(n): one of n numbers, 0 to n - 1). Only a number that is the
// whole argument counts, 200 or -200, never one inside a sum: in circle(w / 2,
// 100, 20) the 2 is not an x.
//
// Which commands take which, and where, is read from their signatures in
// api/reference.json, by the names of their arguments, so a new command needs
// nothing here: x, x1, x2… are an x, y… a y, c (a colour, which may be a hue
// number) a hue, and ms a time. h is a hue only in hue(h, …): elsewhere, as in
// rect(x, y, w, h), it is how high. n is a range only in rnd(n).
//
// Some numbers say what they are by themselves (meaningAt()): one after % is what
// is left over, a minus number is below zero, and one between 0 and 1 is a part
// of one. Math.sin, Math.cos and Math.PI are a turn. The 5 of i < 5 in a for
// loop's head is how far it goes round (roundsOf()).

import { isValue } from '../../engine/javascript.js';

const ROLES = [[/^x\d?$/, 'x'], [/^y\d?$/, 'y'], [/^c$/, 'hue'], [/^ms$/, 'ms']];
const OWN = { 'hue h': 'hue', 'rnd n': 'range' }; // a name that means this only in one command
const roleOf = (name, argument) => OWN[`${name} ${argument}`] ?? ROLES.find(([rule]) => rule.test(argument))?.[1] ?? null;
export const TURNS = ['sin', 'cos', 'PI']; // of Math

// ['circle(x, y, r, [fill])', …] → { circle: ['x', 'y', null, null], … }
export function rolesOf(signatures) {
  const table = {};
  for (const signature of signatures) {
    const [, name, list] = /^([\w.]+)\((.*)\)$/.exec(signature) ?? []; // editor.shake(ms) too
    if (!name) continue;
    const roles = list.split(',').map((part) => roleOf(name, part.replace(/[[\]\s]/g, '')));
    if (roles.some(Boolean)) table[name] = roles;
  }
  return table;
}

// [{ at, length, role, value, partner }] for each number that has a role.
// partner is the other half of the same place, when that is a number too: the y
// after an x, the x before a y. A call that is not closed yet still counts, for
// code that is being typed.
export function findRoles(tokens, table) {
  const found = [];
  const open = []; // one for each open bracket: { roles, arg, parts, found }
  const seen = []; // the tokens that mean something, the last one last

  // The argument that ends here: is it one number alone?
  function endArgument(call) {
    const role = call.roles?.[call.arg];
    const { parts } = call;
    const isNegative = parts.length === 2 && parts[0].text === '-';
    const lone = parts.length === 1 || isNegative ? parts.at(-1) : null;
    const value = Number(lone?.text) * (isNegative ? -1 : 1);
    if (role && lone?.kind === 'number' && Number.isFinite(value)) {
      const number = { at: lone.at, length: lone.text.length, role, value };
      call.found[call.arg] = number;
      found.push(number);
    }
    call.parts = [];
  }

  function endCall(call) {
    endArgument(call);
    call.found.forEach((number, i) => {
      if (number.role !== 'x' && number.role !== 'y') return;
      const other = call.found[number.role === 'x' ? i + 1 : i - 1];
      if (other && other.role !== number.role && (other.role === 'x' || other.role === 'y')) number.partner = other;
    });
  }

  for (const token of tokens) {
    if (token.kind === 'space' || token.kind === 'comment') continue;
    const call = open.at(-1);
    const isMark = token.kind === 'mark';
    if (isMark && '([{'.includes(token.text)) {
      call?.parts.push(token); // a bracket inside an argument: it is not a number alone
      open.push({ roles: token.text === '(' ? table[nameBefore(seen)] : null, arg: 0, parts: [], found: [] });
    } else if (isMark && ')]}'.includes(token.text)) {
      if (call) endCall(open.pop());
    } else if (isMark && token.text === ',' && call) {
      endArgument(call);
      call.arg += 1;
    } else {
      call?.parts.push(token);
    }
    seen.push(token);
  }
  while (open.length) endCall(open.pop());
  return found;
}

// The command a ( calls: circle, or editor.shake, but not the circle of ball.circle.
function nameBefore(seen) {
  const [word, dot, owner] = [seen.at(-1), seen.at(-2), seen.at(-3)];
  if (word?.kind !== 'word') return null;
  if (dot?.text !== '.') return word.text;
  const isAlone = seen.at(-4)?.text !== '.';
  return owner?.kind === 'word' && isAlone ? `${owner.text}.${word.text}` : null;
}

// What the number or word at the cursor is for: { meaning, at }, where meaning is
// { x, y, hue, ms, range } from found (findRoles()), or else what the number says
// by itself, { remainder }, { below } or { part }, { rounds: [from, last, name] }
// in a for loop's head, or { turn: 'sin' } for Math.sin.
// at: where the number or word starts. Or null.
export function meaningAt(tokens, found, cursor) {
  const touches = ({ at, length = 0 }) => at <= cursor && cursor <= at + length;
  const number = found.find(touches);
  if (number) {
    const meaning = { [number.role]: number.value };
    if (number.partner) meaning[number.partner.role] = number.partner.value;
    return { meaning, at: number.at };
  }
  const i = tokens.findIndex((token) => (token.kind === 'number' || token.kind === 'word') && touches({ at: token.at, length: token.text.length }));
  if (i < 0) return null;
  const token = tokens[i];
  const before = (j) => { // the last token before j that means something
    for (let k = j - 1; k >= 0; k--) if (tokens[k].kind !== 'space' && tokens[k].kind !== 'comment') return k;
    return -1;
  };
  const dot = before(i);
  if (token.kind === 'word') {
    const isMath = tokens[dot]?.text === '.' && tokens[before(dot)]?.text === 'Math';
    return isMath && TURNS.includes(token.text) ? { meaning: { turn: token.text }, at: token.at } : null;
  }
  let value = Number(token.text);
  if (!Number.isFinite(value)) return null;
  const sign = tokens[dot];
  if (sign?.text === '-' && !isValue(tokens[before(dot)])) value = -value; // in x - 5 the minus is not the number's
  if (sign?.text === '%') return { meaning: { remainder: value }, at: token.at };
  const loop = roundsOf(tokens, i, before);
  if (loop) return { meaning: { rounds: loop }, at: token.at };
  if (value < 0) return { meaning: { below: value }, at: token.at };
  if (value > 0 && value < 1) return { meaning: { part: value }, at: token.at };
  return null;
}

// for (let i = 0; i < 5; i++): with the cursor on the 5, [0, 4, 'i'], the first
// and the last i that the loop goes round with. Only i < n and i <= n, after the
// first ; of a for loop's head that starts i at a number. Or null.
function roundsOf(tokens, i, before) {
  let sign = before(i);
  const isAlso = tokens[sign]?.text === '=' && tokens[before(sign)]?.text === '<'; // <= comes as < and =
  if (isAlso) sign = before(sign);
  const name = before(sign);
  const semicolon = before(name);
  if (tokens[sign]?.text !== '<' || tokens[name]?.kind !== 'word' || tokens[semicolon]?.text !== ';') return null;
  let k = semicolon;
  const head = []; // what is between ( and the ;, the last one first
  for (k = before(k); k >= 0 && tokens[k].text !== '(' && tokens[k].text !== ';'; k = before(k)) head.unshift(tokens[k]);
  if (tokens[k]?.text !== '(' || tokens[before(k)]?.text !== 'for') return null;
  const at = head.findIndex((token) => token.text === tokens[name].text);
  const [equals, first] = [head[at + 1], head[at + 2]];
  const isNegative = first?.text === '-';
  const start = Number((isNegative ? head[at + 3] : first)?.text) * (isNegative ? -1 : 1);
  if (at < 0 || equals?.text !== '=' || !Number.isFinite(start)) return null;
  const end = Number(tokens[i].text);
  return [start, isAlso ? end : end - 1, tokens[name].text];
}
