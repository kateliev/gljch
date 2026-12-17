// Cuts HTML, and the CSS inside it, into pieces that have a colour of their
// own: { kind, text }. Joined again, the pieces are the code exactly. It never
// fails: broken HTML is cut as well as it goes.
//
// kinds: tag, attribute, string, comment, entity, doctype, property, number,
// selector, mark (< > = { } : ;) and text

const STICKY = (source) => new RegExp(source, 'y');
const COMMENT = STICKY('<!--[^]*?(?:-->|$)');
const DOCTYPE = STICKY('<![^>]*>?');
const TAG_OPEN = STICKY('(</?)([a-zA-Z][\\w-]*)');
const SPACE = STICKY('\\s+');
const ATTRIBUTE = STICKY('[^\\s=>/"\'<]+');
const QUOTED = STICKY('"[^"]*"?|\'[^\']*\'?');
const UNQUOTED = STICKY('[^\\s>"\'<]+');
const TAG_END = STICKY('/?>');
const TEXT = /[^<&]+|&(?:#\d+|#x[\da-f]+|\w+);?|[<&]/iy;

export function tokenize(code) {
  const tokens = [];
  const push = (kind, text) => { if (text) tokens.push({ kind, text }); };
  let at = 0;

  const take = (pattern) => {
    pattern.lastIndex = at;
    const found = pattern.exec(code);
    if (found) at += found[0].length;
    return found;
  };

  while (at < code.length) {
    let found;
    if ((found = take(COMMENT))) push('comment', found[0]);
    else if ((found = take(DOCTYPE))) push('doctype', found[0]);
    else if ((found = take(TAG_OPEN))) {
      push('mark', found[1]);
      push('tag', found[2]);
      const name = found[2].toLowerCase();
      const isClosing = found[1] === '</';
      let attribute = '';
      while (at < code.length) {
        if ((found = take(SPACE))) push('text', found[0]);
        else if ((found = take(TAG_END))) {
          push('mark', found[0]);
          if (name === 'style' && !isClosing) at = rawCss(code, at, tokens);
          break;
        } else if ((found = take(ATTRIBUTE))) {
          attribute = found[0].toLowerCase();
          push('attribute', found[0]);
        } else if (code[at] === '=') {
          push('mark', '=');
          at++;
          if ((found = take(QUOTED))) {
            if (attribute === 'style' && found[0].length > 1) {
              const quote = found[0][0];
              const closed = found[0].endsWith(quote) && found[0].length > 1;
              push('string', quote);
              tokens.push(...css(found[0].slice(1, closed ? -1 : undefined), { inBlock: true }));
              if (closed) push('string', quote);
            } else push('string', found[0]);
          } else if ((found = take(UNQUOTED))) push('string', found[0]);
        } else break; // a < or a quote out of place: the tag ends here
      }
    } else if ((found = take(TEXT))) push(/^&./.test(found[0]) ? 'entity' : 'text', found[0]);
    else push('text', code[at++]); // never happens, but never loops either
  }
  return tokens;
}

// The inside of <style>, up to </style>. Gives where it ends.
function rawCss(code, from, tokens) {
  const end = code.slice(from).search(/<\/style/i);
  const to = end < 0 ? code.length : from + end;
  tokens.push(...css(code.slice(from, to)));
  return to;
}

const CSS_PIECE = /\/\*[^]*?(?:\*\/|$)|"[^"]*"?|'[^']*'?|#[\da-f]{3,8}\b|-?(?:\d+\.?\d*|\.\d+)(?:[a-z%]+)?|@?[a-z_-][\w-]*|\s+|[^]/giy;

// In a block, before a colon a word is a property; outside one it is a
// selector, like h1, .class or #id.
export function css(code, { inBlock = false } = {}) {
  const tokens = [];
  let depth = inBlock ? 1 : 0;
  let isValue = false;
  CSS_PIECE.lastIndex = 0;
  for (let found; (found = CSS_PIECE.exec(code));) {
    const [text] = found;
    const first = text[0];
    let kind = 'text';
    if (text.startsWith('/*')) kind = 'comment';
    else if (first === '"' || first === "'") kind = 'string';
    else if (/\s/.test(first)) kind = 'text';
    else if (first === '{') { depth++; isValue = false; kind = 'mark'; }
    else if (first === '}') { depth = Math.max(0, depth - 1); isValue = false; kind = 'mark'; }
    else if (first === ';') { isValue = false; kind = 'mark'; }
    else if (first === ':' && depth > 0 && !isValue) { isValue = true; kind = 'mark'; }
    else if (first === '#' && (isValue || depth === 0)) kind = isValue ? 'number' : 'selector';
    else if (/^-?[\d.]/.test(text)) kind = 'number';
    else if (first === '@') kind = 'tag';
    else if (/^[a-z_-]/i.test(first)) kind = depth === 0 ? 'selector' : isValue ? 'value' : 'property';
    else if (depth === 0 && /[.#:>*]/.test(first)) kind = 'selector';
    tokens.push({ kind, text });
  }
  return tokens;
}
