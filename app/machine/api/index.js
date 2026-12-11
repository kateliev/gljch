// The whole language: everything exported here becomes a global in a program.
// (W, H and ctx are added by worker.js when the program starts.)
// Anything new needs a record in content/reference/reference.json; the tests check.

export * from './text.js';
export * from './colour.js';
export * from './shapes.js';
export * from './time.js';
export * from './sound.js';
export * from './program.js';
export * from './editor.js';
export * from './ui.js';
