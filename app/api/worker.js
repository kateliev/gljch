// What runs a program: the engine's machine, with our commands in it. The page
// starts one of these for every run.

import * as api from './index.js';
import { startMachine } from '../engine/machine/index.js';

const { values, ...commands } = api;
startMachine(commands, values);
