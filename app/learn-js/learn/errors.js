// What the machine says when a program fails, in plain words. The message itself
// stays as it is under the code; this is said beside it. Browsers word their
// messages differently, so each rule knows more than one way to say it.

const RULES = [
  [/Can't find variable: ([\w$]+)|([\w$]+) is not defined/, (safari, other) => `The machine does not know the word ${safari ?? other}. Check how it is spelled: capitals count, so Print is not print. Is it in the reference?`],
  [/([\w$.]+) is not a function/, (name) => `${name} is not a command, so it cannot be called with brackets. Check the spelling, or look it up in the reference.`],
  [/missing \) after argument list|expected '\)'|Expected '\)'/, () => 'A ) is missing. Every ( needs a ) to close it, usually at the end of the line.'],
  [/Unexpected end of input|end of script|Unexpected EOF/i, () => 'Something was opened and never closed: a bracket ( { [ or a quote. The machine got to the end still waiting for it.'],
  [/Invalid or unexpected token|unterminated string|Unterminated string/i, () => 'A quote was opened and never closed, or a strange character got in. Words need a " at both ends.'],
  [/Unexpected identifier|unexpected token: identifier/i, () => 'Two words stand side by side with nothing between them. A comma, a bracket or a new line may be missing.'],
  [/Unexpected token|unexpected token|Unexpected string|Unexpected number/i, () => 'Something is in a place where the machine did not expect it. Look at the line it names, and the line above it.'],
  [/before initiali[sz]ation|can't access lexical declaration|Cannot access uninitialized/i, () => 'A name is used before the line that makes it. The let or const line has to come first.'],
  [/constant variable|to const|readonly/i, () => 'A const never changes: that is what it is for. To give a name a new value, make it with let.'],
  [/Cannot read propert|is undefined|is null|of undefined|of null/i, () => 'Something has no value yet: a name that was never given one. Check that it was set before this line.'],
];

export function explain(message = '') {
  for (const [rule, say] of RULES) {
    const match = rule.exec(message);
    if (match) return say(...match.slice(1));
  }
  return 'Read what it says under the code, and look at the line it names: the mistake is there, or just above it.';
}
