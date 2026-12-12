// The program's side of the camera: the latest picture, copied out of the shared
// memory, where the next one is already being written.

import { cameraSize, SENSORS, USUAL_CAMERA_WIDTH } from '../sensors/layout.js';
import { post } from './post.js';
import { state } from './state.js';

const CAMERA = SENSORS.indexOf('camera');
const ANSWER_MS = 4000;

let width = USUAL_CAMERA_WIDTH;
let black = null;
let current = null; // { count, pixels, w, h }
let given = null; // what the program got last
let before = null; // the one before stays as it was, for programs that compare two
let canvas = null;
let drawn = null;

// Waits until the camera is as asked, or is not going to be.
export function setCamera(options) {
  if (options.w) width = Number(options.w) || width;
  const { cameraAnswers, available } = state.memory;
  if (!available[CAMERA]) black = null;
  const answer = Atomics.load(cameraAnswers, 0);
  post({ type: 'request', name: 'camera', value: options });
  if (self.crossOriginIsolated) Atomics.wait(cameraAnswers, 0, answer, ANSWER_MS);
  given = null;
}

// { pixels, w, h }
export function latestPicture() {
  given = state.memory.available[CAMERA] ? cameraPicture() : blackPicture();
  return given;
}

// Of the picture the program is busy with, even if there is a newer one.
export const pictureSize = () => given ?? latestPicture();

function cameraPicture() {
  const { memory } = state;
  let count = Atomics.load(memory.pictureCount, 0);
  if (count === current?.count) return current;

  let next;
  do { // again, if two newer ones came meanwhile: then this one was being written
    count = Atomics.load(memory.pictureCount, 0);
    const turn = count & 1;
    const [w, h] = memory.pictureSizes.slice(turn * 2, turn * 2 + 2);
    const length = w * h * 4;
    const pixels = before?.pixels.length === length ? before.pixels : new Uint8ClampedArray(length);
    pixels.set(memory.pictures[turn].subarray(0, length));
    next = { count, pixels, w, h };
  } while (Atomics.load(memory.pictureCount, 0) > count + 1);
  before = current;
  current = next;
  return current;
}

// Without a camera, the picture is black, and as big as it would have been.
function blackPicture() {
  const [w, h] = cameraSize(width, ...state.memory.screen);
  if (black?.w !== w || black?.h !== h) {
    const pixels = new Uint8ClampedArray(w * h * 4);
    for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
    black = { pixels, w, h };
  }
  return black;
}

// The latest picture as something that can be drawn.
export function cameraCanvas() {
  const picture = latestPicture();
  if (picture === drawn) return canvas;
  canvas ??= new OffscreenCanvas(picture.w, picture.h);
  if (canvas.width !== picture.w || canvas.height !== picture.h) Object.assign(canvas, { width: picture.w, height: picture.h });
  canvas.getContext('2d').putImageData(new ImageData(picture.pixels, picture.w, picture.h), 0, 0);
  drawn = picture;
  return canvas;
}
