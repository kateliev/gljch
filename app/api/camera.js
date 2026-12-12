import { cameraCanvas, latestPicture, setCamera } from '../engine/machine/camera.js';
import { postLimited } from '../engine/machine/post.js';

export function camera({ facing, w } = {}) { setCamera({ facing, w }); }
export function cam() { return cameraCanvas(); }
export function camPixels() { return latestPicture().pixels; }

export function camColor(u, v) {
  const { pixels, w, h } = latestPicture();
  const x = Math.min(w - 1, Math.max(0, Math.floor(u * w)));
  const y = Math.min(h - 1, Math.max(0, Math.floor(v * h)));
  const [r, g, b] = pixels.subarray((y * w + x) * 4);
  return `rgb(${r},${g},${b})`;
}

export function torch(on = true) { postLimited({ type: 'request', name: 'torch', value: on }); }
