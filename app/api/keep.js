// Pictures and clips to keep. A program only makes them: its user decides
// whether to save or share them, with a button.

import { present } from '../engine/machine/display.js';
import { postLimited } from '../engine/machine/post.js';

export function snap() {
  present();
  postLimited({ type: 'request', name: 'snap' });
}
export function record(seconds = 5) { postLimited({ type: 'request', name: 'record', value: seconds }); }
