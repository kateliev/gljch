// What a number in the code is for, when a command says so: an x (how far across
// from the left edge), a y (how far down from the top), or a hue (a colour, as a
// place on the colour wheel, 0 to 360). Only a number that is the whole argument
// counts, 200 or -200, never one inside a sum: in circle(w / 2, 100, 20) the 2 is
// not an x.
//
// Which commands take which, and where, is read from their signatures in
// api/reference.json, by the names of their arguments, so a new command needs
// nothing here: x, x1, x2… are an x, y… a y, and c (a colour, which may be a
// hue number) a hue. h is a hue only in hue(h, …): elsewhere, as in rect(x, y, w, h),
// it is how high.

const ROLES = [[/^x\d?$/, 'x'], [/^y\d?$/, 'y'], [/^c$/, 'hue']];
const roleOf = (name, argument) => (name === 'hue' && argument === 'h' ? 'hue' : ROLES.find(([rule]) => rule.test(argument))?.[1] ?? null);

// ['circle(x, y, r, [fill])', …] → { circle: ['x', 'y', null, null], … }
export function rolesOf(signatures) {
  const table = {};
  for (const signature of signatures) {
    const [, name, list] = /^(\w+)\((.*)\)$/.exec(signature) ?? [];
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
  let before = null; // the last token that means something
  let beforeThat = null;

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
      const isCall = token.text === '(' && before?.kind === 'word' && beforeThat?.text !== '.';
      open.push({ roles: isCall ? table[before.text] : null, arg: 0, parts: [], found: [] });
    } else if (isMark && ')]}'.includes(token.text)) {
      if (call) endCall(open.pop());
    } else if (isMark && token.text === ',' && call) {
      endArgument(call);
      call.arg += 1;
    } else {
      call?.parts.push(token);
    }
    beforeThat = before;
    before = token;
  }
  while (open.length) endCall(open.pop());
  return found;
}
