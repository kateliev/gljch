// What the machine says when a program fails, in plain words. The message itself
// stays as it is under the code; this is said beside it, in the panel's language
// (learn.json's learn.errors). Browsers word their messages differently, so each
// rule knows more than one way to say it.

const RULES = [
  [/Can't find variable: ([\w$]+)|([\w$]+) is not defined/, 'notDefined'],
  [/([\w$.]+) is not a function/, 'notCommand'],
  [/missing \) after argument list|expected '\)'|Expected '\)'/, 'noClose'],
  [/Unexpected end of input|end of script|Unexpected EOF/i, 'notClosed'],
  [/Invalid or unexpected token|unterminated string|Unterminated string/i, 'quote'],
  [/Unexpected identifier|unexpected token: identifier/i, 'sideBySide'],
  [/Unexpected token|unexpected token|Unexpected string|Unexpected number/i, 'unexpected'],
  [/before initiali[sz]ation|can't access lexical declaration|Cannot access uninitialized/i, 'tooEarly'],
  [/constant variable|to const|readonly/i, 'constant'],
  [/Cannot read propert|is undefined|is null|of undefined|of null/i, 'noValue'],
];

// texts: { rule: text with {name} where the name the message is about goes }
export function explain(message = '', texts) {
  for (const [rule, key] of RULES) {
    const match = rule.exec(message);
    if (match) return texts[key].replace('{name}', match.slice(1).find(Boolean) ?? '');
  }
  return texts.other;
}
