// The first thing that runs, as in play-js/start.js.

import { goOffline } from '../interface/offline/index.js';

const isLeaving = await goOffline().catch((error) => console.warn('offline mode:', error));
if (!isLeaving) await import('./main.js');
