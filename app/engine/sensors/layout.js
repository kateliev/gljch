// Where every sensor value is in the memory that the page and a program share.
//
// A program is usually stuck inside its own loop, so it cannot receive messages.
// The page writes what the sensors say into this memory, and the program reads it
// whenever it likes. Both sides open it with the same openMemory(), so they
// always agree on what is where.
//
// Without shared memory, a program gets memory of its own. Nobody writes into
// that, so every sensor says zero, and nothing fails.

export const MAX_TOUCHES = 10;
export const MAX_KEYS = 16;
export const BANDS = 32;
export const GRID_W = 32;
export const GRID_H = 24;
export const CHIRP_SLOTS = 8;
export const CHIRP_MAX_JSON_BYTES = 128;
export const INPUT_MAX_BYTES = 512;

// Camera pictures are as wide as a program asks, up to this, and have the shape
// of the screen.
export const USUAL_CAMERA_WIDTH = 320;
const SMALLEST_CAMERA_WIDTH = 8;
const LARGEST_CAMERA_WIDTH = 640;
const MAX_PIXELS = LARGEST_CAMERA_WIDTH * 1440;

export function cameraSize(width, screenWidth, screenHeight) {
  const shape = screenHeight / screenWidth || 1;
  const fits = Math.min(LARGEST_CAMERA_WIDTH, Math.sqrt(MAX_PIXELS / shape));
  const w = Math.floor(Math.min(fits, Math.max(SMALLEST_CAMERA_WIDTH, width)));
  return [w, Math.max(1, Math.floor(w * shape))];
}

// What has() knows about. "motion" is the phone's own movement.
export const SENSORS = ['camera', 'mic', 'motion', 'touch', 'vibrate', 'torch'];

// name: how many numbers
const WHOLE = {
  // Events. Each one adds 1; a reader compares with the last count it saw.
  keyPresses: 1,
  taps: 1,
  shakes: 1,
  beats: 1,
  screenChanges: 1,
  framesInFlight: 1,
  pageHidden: 1,
  chirps: 1,
  chirpBusy: 1,
  chirpLengths: CHIRP_SLOTS,
  inputAnswers: 1,
  inputLength: 1,

  // The camera writes its two pictures in turns: the latest is number
  // pictureCount & 1.
  pictureCount: 1,
  pictureSizes: 4, // width, height, width, height
  cameraAnswers: 1, // goes up when camera() got what it asked for

  lastKey: 1, // as a number, see keys.js
  heldKeys: MAX_KEYS * 2, // for each key: what it types, and what is printed on it
  available: SENSORS.length, // 1 for each sensor that is on
  touchIds: MAX_TOUCHES, // the number of each finger, from 1; 0 is no finger
};

const FRACTIONS = {
  screen: 2, // width and height, in CSS pixels
  // Places on the screen are 0..1 here, so that they fit any resolution.
  mouse: 3, // x, y, and 1 while it is down
  touches: MAX_TOUCHES * 2, // x and y of each finger

  // The phone's body: x right, y down, z into the glass
  tilt: 2, // -1..1
  heading: 1, // 0..360
  accel: 3, // m/s², without gravity
  gravity: 3, // its direction, 1 long

  // The microphone, 0..1
  loudness: 1,
  bands: BANDS, // how loud each pitch is, from low to high

  // What moves in front of the camera, 0..1
  movement: 1,
  movementCenter: 3, // x, y, and 1 if anything moves at all
  movementGrid: GRID_W * GRID_H,
};

const BYTES = {
  chirpBytes: CHIRP_SLOTS * CHIRP_MAX_JSON_BYTES,
  inputBytes: INPUT_MAX_BYTES,
};

const count = (slots) => Object.values(slots).reduce((sum, length) => sum + length, 0);
const WHOLE_BYTES = count(WHOLE) * Int32Array.BYTES_PER_ELEMENT;
const FRACTION_BYTES = count(FRACTIONS) * Float32Array.BYTES_PER_ELEMENT;

export function createBuffers() {
  const Memory = globalThis.crossOriginIsolated ? SharedArrayBuffer : ArrayBuffer;
  return {
    values: new Memory(WHOLE_BYTES + FRACTION_BYTES + count(BYTES)),
    pictures: new Memory(MAX_PIXELS * 4 * 2),
  };
}

// One small array for every name above: memory.mouse[0], memory.taps[0].
export function openMemory({ values, pictures }) {
  const memory = {};
  memory.pictures = [0, 1].map((i) => new Uint8ClampedArray(pictures, i * MAX_PIXELS * 4, MAX_PIXELS * 4));
  let at = 0;
  const open = (slots, Numbers) => {
    for (const [name, length] of Object.entries(slots)) {
      memory[name] = new Numbers(values, at, length);
      at += length * Numbers.BYTES_PER_ELEMENT;
    }
  };
  open(WHOLE, Int32Array);
  open(FRACTIONS, Float32Array);
  open(BYTES, Uint8Array);
  return memory;
}
