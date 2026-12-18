// The first thing that runs, and the only thing before the service worker is
// there. If the page has to load again for it, nothing else was loaded in vain.

import { goOffline } from '../interface/offline/index.js';

const isLeaving = await goOffline().catch((error) => console.warn('offline mode:', error));
if (!isLeaving) await import('./main.js');
