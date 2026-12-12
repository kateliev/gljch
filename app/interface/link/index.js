// A program as a link. The code is inside the link itself, after the #, which
// browsers do not send to any server.

const MAX_LENGTH = 100_000; // of a link
const MAX_CODE = 1_000_000;
const SHORT = 1; // how a short link is packed: the first byte of it says

export async function makeLink({ name, code }) {
  const link = new URL(location.href);
  link.hash = new URLSearchParams({ name, code: await pack(code) });
  return link.href;
}

// The same, as short as it gets, for a QR code: #c= and one packed piece, with
// the name on the first line.
export async function makeShortLink({ name, code }) {
  const link = new URL(location.href);
  link.hash = `c=${toLetters([SHORT, ...await deflate(`${name}\n${code}`)])}`;
  return link.href;
}

// The program in the address bar, or null. Fails if the link is damaged.
export async function takeLink() {
  const parts = new URLSearchParams(location.hash.slice(1));
  const short = parts.get('c');
  const packed = short ?? parts.get('code');
  if (!packed) return null;
  // Take it out, or the next reload would bring it again.
  history.replaceState(null, '', location.pathname + location.search);
  if (packed.length > MAX_LENGTH) throw new Error('too long');
  let bytes = toBytes(packed);
  if (short) {
    if (bytes[0] !== SHORT) throw new Error('made by a newer gljch');
    bytes = bytes.subarray(1);
  }
  const text = await inflate(bytes);
  if (text.length > MAX_CODE) throw new Error('too long');
  if (!short) return { name: parts.get('name') || 'program', code: text };
  const end = text.indexOf('\n');
  return { name: text.slice(0, end) || 'program', code: text.slice(end + 1) };
}

const pack = async (text) => toLetters(await deflate(text));

// Letters that can be in a link as they are
function toLetters(bytes) {
  const letters = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return btoa(letters).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function toBytes(letters) {
  return Uint8Array.from(atob(letters.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0));
}

const deflate = async (text) => new Uint8Array(await through(new CompressionStream('deflate-raw'), text).arrayBuffer());
const inflate = (bytes) => through(new DecompressionStream('deflate-raw'), bytes).text();

const through = (stream, data) => new Response(new Blob([data]).stream().pipeThrough(stream));
