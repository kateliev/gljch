// The landing page at the top of the site, put together: the page itself, and
// the visit counted, as every page counts its own.

import { startLanding } from './interface/landing/index.js';
import { countVisit } from './interface/visits/index.js';

startLanding();
countVisit();
