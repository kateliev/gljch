// What the Datasette (sound / cassette tape) window says.

export const tape = {
  title: 'Datasette',
  hint: 'Play this program into another device\'s microphone, save it as a .wav, or record it onto real audio cassette tape.',
  play: 'play',
  stop: 'stop',
  wav: 'save .wav',
  listen: 'listen',
  listening: 'listening for a Datasette signal…',
  pilot: (pct) => `locked onto tape pilot (${pct})…`,
  hearing: (got, total, pct) => `loading block ${got} / ${total} (${pct})`,
  playing: (at, total, blocks) => `playing ${at}s / ${total}s (${blocks} blocks)`,
  noMic: 'microphone was not allowed',
};
