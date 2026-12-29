// The kinds of step a lesson is made of. A kind says what the panel shows for a
// step and what it does there; the lesson (../lesson.js) does the rest: the text,
// the hints, putting the code in, and watching the runs.
//
// A kind is { render(s) gives the HTML under the text, start(s) gives the code to
// put in (the step's own, if it has none), click(button, s), pointer(event, s),
// key(event, s) say whether it was theirs, check(s) adds to the step's check,
// after(s) gives what to say once a run has ended }. Every part may be left out.
// s: see ../lesson.js, stepContext().

import { order } from './order.js';
import { tweak } from './tweak.js';
import { gap } from './gap.js';
import { predict } from './predict.js';
import { dare } from './dare.js';
import { keep } from './keep.js';
import { drag, point, read, tap } from './board.js';
import { aim, cursor, pick, spin } from './wheel.js';
import { ask, count, roll, slide } from './gauges.js';
import { orbit } from './orbit.js';
import { list, loop } from './counting.js';
import { first } from './signs.js';
import { switches } from './logic.js';
import { sort } from './sort.js';
import { machine } from './machine.js';
import { frames } from './frames.js';
import { mix } from './mix.js';
import { bug, trace } from './thinking.js';

const plain = {}; // the text, the code and the check are enough

// example: a real one from gljch's examples, which its lesson.json names
// The basics', with no code to write: drag, read, tap and point (board.js),
// spin, pick, aim and cursor (wheel.js), slide, ask, count and roll (gauges.js),
// orbit (orbit.js), loop and list (counting.js), first (signs.js), switches
// (logic.js), sort (sort.js), machine (machine.js), frames (frames.js),
// mix (mix.js), and bug and trace (thinking.js).
// A kind may also have place(number, s): what the number at
// the cursor in the code is for (editor/roles.js).
export const KINDS = {
  run: plain, fix: plain, write: plain, break: plain, example: plain, predict, tweak, gap, order, dare, keep,
  drag, read, tap, point, spin, pick, aim, cursor, slide, ask, count, roll, orbit, loop, list, first, switches,
  sort, machine, frames, mix, bug, trace,
};
