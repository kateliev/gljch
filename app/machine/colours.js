// A number is a hue on the rainbow; anything else is a CSS colour.
export const toCss = (c) => (typeof c === 'number' ? `hsl(${c},100%,55%)` : String(c));
