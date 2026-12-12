import { setResolution } from '../engine/machine/display.js';
import { postLimited } from '../engine/machine/post.js';

export function resolution(scale = 1) { setResolution(scale); }
export function orientationLock(way) { postLimited({ type: 'request', name: 'orientation', value: way }); }
