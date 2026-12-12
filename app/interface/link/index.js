// A program as a link. The code is inside the link itself, after the #, which
// browsers do not send to any server.

const MAX_LENGTH = 100_000; // of a link
const MAX_CODE = 1_000_000;

export async function makeLink({ name, code }) {
  const link = new URL(location.href);
  link.hash = new URLSearchParams({ name, code: await pack(code) });
  return link.href;
}

// The program in the address bar, or null. Fails if the link is damaged.
export async function takeLink() {
  const parts = new URLSearchParams(location.hash.slice(1));
  const packed = parts.get('code');
  if (!packed) return null;
  // Take it out, or the next reload would bring it again.
  history.replaceState(null, '', location.pathname + location.search);
  if (packed.length > MAX_LENGTH) throw new Error('too long');
  const code = await unpack(packed);
  if (code.length > MAX_CODE) throw new Error('too long');
  return { name: parts.get('name') || 'program', code };
}

async function pack(text) {
  const bytes = new Uint8Array(await through(new CompressionStream('deflate-raw'), text).arrayBuffer());
  const letters = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return btoa(letters).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

async function unpack(packed) {
  const letters = atob(packed.replaceAll('-', '+').replaceAll('_', '/'));
  return through(new DecompressionStream('deflate-raw'), Uint8Array.from(letters, (letter) => letter.charCodeAt(0))).text();
}

const through = (stream, data) => new Response(new Blob([data]).stream().pipeThrough(stream));
