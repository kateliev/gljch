// Which numbers in the code are places on the screen: the x (how far across from
// the left edge) or the y (how far down from the top) of a command such as
// circle(x, y, r). Only a number that is the whole argument counts, 200 or -200,
// never one inside a sum: in circle(w / 2, 100, 20) the 2 is not an x.
//
// Which commands take an x or a y, and where, is read from their signatures in
// api/reference.json, so a new command needs nothing here.

// ['circle(x, y, r, [fill])', …] → { circle: ['x', 'y', null, null], … }. x1, y2 and the like count too.
export function axesOf(signatures) {
  const table = {};
  for (const signature of signatures) {
    const [, name, list] = /^(\w+)\((.*)\)$/.exec(signature) ?? [];
    if (!name) continue;
    const axes = list.split(',').map((part) => /^([xy])\d?$/.exec(part.replace(/[[\]\s]/g, ''))?.[1] ?? null);
    if (axes.some(Boolean)) table[name] = axes;
  }
  return table;
}

// [{ at, length, axis, value, partner }] for each number that is an x or a y.
// partner is the other half of the same place, when that is a number too: the y
// after an x, the x before a y. A call that is not closed yet still counts, for
// code that is being typed.
export function findPlaces(tokens, table) {
  const found = [];
  const open = []; // one for each open bracket: { axes, arg, parts, places }
  let before = null; // the last token that means something
  let beforeThat = null;

  // The argument that ends here: is it one number alone?
  function endArgument(call) {
    const axis = call.axes?.[call.arg];
    const { parts } = call;
    const isNegative = parts.length === 2 && parts[0].text === '-';
    const lone = parts.length === 1 || isNegative ? parts.at(-1) : null;
    const value = Number(lone?.text) * (isNegative ? -1 : 1);
    if (axis && lone?.kind === 'number' && Number.isFinite(value)) {
      const place = { at: lone.at, length: lone.text.length, axis, value };
      call.places[call.arg] = place;
      found.push(place);
    }
    call.parts = [];
  }

  function endCall(call) {
    endArgument(call);
    call.places.forEach((place, i) => {
      const other = call.places[place.axis === 'x' ? i + 1 : i - 1];
      if (other && other.axis !== place.axis) place.partner = other;
    });
  }

  for (const token of tokens) {
    if (token.kind === 'space' || token.kind === 'comment') continue;
    const call = open.at(-1);
    const isMark = token.kind === 'mark';
    if (isMark && '([{'.includes(token.text)) {
      call?.parts.push(token); // a bracket inside an argument: it is not a number alone
      const isCall = token.text === '(' && before?.kind === 'word' && beforeThat?.text !== '.';
      open.push({ axes: isCall ? table[before.text] : null, arg: 0, parts: [], places: [] });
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
