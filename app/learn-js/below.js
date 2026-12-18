// In learn-js, text starts below the masthead, where it can be read: at the start
// of a run and after every cls(). In gljch it starts at the very top, under the
// logo and the buttons; that is fine once you know, and confusing on day one.
// A program that says where its text goes, with at(), is left alone.

import { state } from '../engine/machine/state.js';

const TOP = 72; // CSS pixels: the masthead's 64 and a little air (interface/shared/styles/tokens.css)
const TOP_SMALL = 104; // on a small screen the masthead is taller, with the phone's own bar above it

function top() {
  const [width, height] = state.memory?.screen ?? [];
  const isSmall = width <= 700 || height <= 560;
  return Math.round((isSmall ? TOP_SMALL : TOP) * state.scale);
}

export function belowTheMasthead(commands) {
  let isPlaced = false; // at() has said where text goes
  const home = () => { state.x = 0; state.y = top(); };
  const fromHome = (command) => (...args) => {
    if (!isPlaced && state.x === 0 && state.y === 0) home();
    return command(...args);
  };
  return {
    ...commands,
    cls(...args) {
      commands.cls(...args);
      isPlaced = false;
      home();
    },
    at(...args) {
      isPlaced = true;
      return commands.at(...args);
    },
    write: fromHome(commands.write),
    print: fromHome(commands.print),
  };
}
