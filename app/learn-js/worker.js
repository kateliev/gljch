// What runs a program in learn-js: the same machine and commands as gljch's own
// (api/worker.js), with the spy in between, so that the lessons can see what it
// did, and text that starts below the masthead (below.js).

import * as api from '../api/index.js';
import { startMachine } from '../engine/machine/index.js';
import { watch } from './spy.js';
import { belowTheMasthead } from './below.js';

const { values, ...commands } = api;
const spy = watch(commands);
startMachine(belowTheMasthead(spy.commands), values, { beforeEnd: spy.end });
