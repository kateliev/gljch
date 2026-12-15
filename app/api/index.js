// The whole language: everything exported here becomes a global in a program.
// `values` is the one exception: what is inside it does, each under its own name.
// (ctx is added by the engine when the program starts.)
// Anything new needs a record in reference.json, beside this file; the tests check.

export * from './text.js';
export * from './colour.js';
export * from './shapes.js';
export * from './screen.js';
export * from './time.js';
export * from './sound.js';
export * from './chirp.js';
export * from './input.js';
export * from './camera.js';
export * from './picture.js';
export * from './movement.js';
export * from './body.js';
export * from './mic.js';
export * from './keep.js';
export * from './program.js';
export * from './editor.js';
export * from './ui.js';
export * from './values.js';
