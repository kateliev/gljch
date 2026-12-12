import { postLimited } from '../engine/machine/post.js';

export function sound(freq = 440, ms = 100, wave = 'square', vol = 0.15) {
  postLimited({ type: 'sound', freq, ms, wave, vol });
}
export function beep() { sound(880, 80); }
export function noise(ms = 100, vol = 0.15) { sound(0, ms, 'noise', vol); }
