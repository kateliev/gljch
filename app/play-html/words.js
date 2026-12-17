// Every tag, attribute and CSS property that play-html knows, for suggestions
// as you type. What each one means is in content/reference.json.
//
// A snippet is what a suggestion puts in: | is where the cursor goes, and a
// new line in it takes the indent of the line it lands on.

export const TAGS = {
  h1: {}, h2: {}, h3: {}, p: {}, b: {}, i: {},
  br: { snippet: '<br>' },
  hr: { snippet: '<hr>' },
  a: { snippet: '<a href="|"></a>', attributes: ['href', 'target'] },
  img: { snippet: '<img src="|" alt="">', attributes: ['src', 'alt', 'width'] },
  ul: { block: true }, ol: { block: true }, li: {},
  table: { block: true }, tr: { block: true }, td: {}, th: {},
  div: { block: true }, span: {},
  iframe: { snippet: '<iframe src="|"></iframe>', attributes: ['src', 'name', 'width', 'height'] },
  audio: { snippet: '<audio src="|" controls></audio>', attributes: ['src', 'controls'] },
  video: { snippet: '<video src="|" controls></video>', attributes: ['src', 'controls', 'width'] },
  details: { block: true }, summary: {},
  input: { snippet: '<input type="|">', attributes: ['type', 'value', 'min', 'max'] },
  html: { block: true }, head: { block: true }, body: { block: true }, title: {},
  meta: { snippet: '<meta charset="utf-8">', attributes: ['charset', 'name', 'content'] },
  link: { snippet: '<link rel="stylesheet" href="|">', attributes: ['rel', 'href'] },
  style: { block: true },
  marquee: { attributes: ['direction', 'scrollamount'] },
  frameset: { snippet: '<frameset cols="|">\n</frameset>', attributes: ['cols', 'rows'] },
  frame: { snippet: '<frame src="|" name="">', attributes: ['src', 'name'] },
};

// Tags that stand alone: nothing goes inside them, and they are never closed.
export const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'frame', 'link']);

export const EVERY_TAG = ['style', 'class', 'id', 'title', 'contenteditable'];

// Attributes that are there or not, with no value.
export const BARE = new Set(['controls', 'contenteditable']);

export const VALUES = {
  target: ['_blank', 'main'],
  type: ['range', 'color'],
  charset: ['utf-8'],
  rel: ['stylesheet'],
  direction: ['left', 'right', 'up', 'down'],
};

const COLOURS = ['red', 'orange', 'gold', 'yellow', 'lime', 'green', 'skyblue', 'blue', 'purple', 'hotpink', 'pink', 'tomato', 'black', 'white', 'gray', '#ff0', '#00ffcc'];
const SIZES = ['16px', '50%', '100%', '100vh'];

export const CSS = {
  color: COLOURS,
  'font-size': ['16px', '32px', '64px'],
  'font-family': ['sans-serif', 'serif', 'monospace', 'cursive', 'fantasy'],
  'font-weight': ['bold', 'normal'],
  'text-align': ['left', 'center', 'right'],
  background: COLOURS,
  border: ['2px solid black', '4px dashed hotpink', '0'],
  'border-radius': ['8px', '50%'],
  padding: ['16px'],
  margin: ['16px', '0', 'auto'],
  width: SIZES,
  height: SIZES,
  'min-height': ['100vh'],
  display: ['flex', 'block', 'none'],
  'flex-direction': ['row', 'column'],
  gap: ['16px'],
  'flex-wrap': ['wrap'],
  flex: ['1', '2', '3'],
  'align-items': ['center', 'stretch'],
  transform: ['rotate(10deg)', 'scale(1.5)'],
  filter: ['invert(1)', 'hue-rotate(90deg)', 'blur(4px)', 'contrast(200%)', 'grayscale(1)'],
  transition: ['all 0.5s', 'transform 1s'],
  animation: ['spin 2s linear infinite'],
};
