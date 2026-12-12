// How the phone is held and moved.
//
// Phones report this by their own body, and with signs that depend on the maker.
// Programs get it as their user sees the screen: x to the right, y down, like
// everything else that is drawn, and z into the glass.

const RADIANS = Math.PI / 180;
const FULL_TILT = 60 * RADIANS;
const SHAKE = 15; // m/s²
const SHAKE_PAUSE_MS = 600;
const FIRST_EVENT_MS = 400; // a computer has no such sensors, and stays silent
const EVENTS = [globalThis.DeviceMotionEvent, globalThis.DeviceOrientationEvent];

const clamp = (value) => Math.min(1, Math.max(-1, value));
const round = (degrees) => ((degrees % 360) + 360) % 360;
const unit = (vector) => {
  const length = Math.hypot(...vector) || 1;
  return vector.map((value) => value / length);
};

// From the phone's own directions (x to its right, y to its top, z out of the
// glass) to the screen's, however far the screen is turned.
export function toScreen([x, y, z], angle) {
  const cos = Math.cos(angle * RADIANS);
  const sin = Math.sin(angle * RADIANS);
  return [x * cos - y * sin, -(x * sin + y * cos), -z];
}

// Where down is, in the phone's own directions.
export function downOf({ beta, gamma }) {
  const b = beta * RADIANS;
  const g = gamma * RADIANS;
  return [Math.cos(b) * Math.sin(g), -Math.sin(b), -Math.cos(b) * Math.cos(g)];
}

// -1..1 each way, from where down is on the screen
export function tiltOf([x, y, z]) {
  return [Math.atan2(x, Math.hypot(y, z)), Math.atan2(y, Math.hypot(x, z))].map((angle) => clamp(angle / FULL_TILT));
}

export function createBody(memory) {
  let down = null; // in the phone's own directions
  let hasOrientation = false;
  let lastShake = -Infinity;
  let pose = null; // what the simulator says, where there are no sensors
  let onFirst = null;
  let isAbsent = false;
  let lastOpening = 0;

  const angle = () => screen.orientation?.angle ?? window.orientation ?? 0;

  function setDown(vector) {
    down = vector;
    const onScreen = toScreen(vector, angle());
    memory.gravity.set(onScreen);
    memory.tilt.set(tiltOf(onScreen));
  }

  function setAccel(vector, time) {
    memory.accel.set(vector);
    if (Math.hypot(...vector) < SHAKE || time - lastShake < SHAKE_PAUSE_MS) return;
    lastShake = time;
    Atomics.add(memory.shakes, 0, 1);
  }

  function onOrientation(event) {
    if (event.beta === null || event.gamma === null) return;
    hasOrientation = true;
    setDown(downOf(event));
    const compass = event.webkitCompassHeading ?? (event.alpha === null ? 0 : 360 - event.alpha);
    memory.heading[0] = round(compass + angle());
    onFirst?.();
  }

  function onMotion(event) {
    const all = vectorOf(event.accelerationIncludingGravity);
    if (!all) return;
    if (!hasOrientation) setDown(unit(all.map((value, i) => (down?.[i] ?? 0) * 0.8 - value * 0.02)));
    // At rest, a phone reports being pushed up by the table. iPhones turn every sign around.
    const sign = hasOrientation && all.reduce((sum, value, i) => sum + value * down[i], 0) > 5 ? -1 : 1;
    const own = vectorOf(event.acceleration) ?? all.map((value, i) => value + sign * 9.81 * down[i]);
    setAccel(toScreen(own.map((value) => value * sign), angle()), event.timeStamp);
    onFirst?.();
  }

  // Only inside a tap or a click: some browsers ask. Fails if the answer is no.
  async function open() {
    if (isAbsent) throw new DOMException('no motion sensors', 'NotFoundError');
    const id = ++lastOpening;
    const answers = await Promise.all(EVENTS.map((event) => event?.requestPermission?.() ?? 'granted'));
    if (answers.includes('denied')) throw new DOMException('not allowed', 'NotAllowedError');
    if (id !== lastOpening) return; // too late: closed
    addEventListener('deviceorientation', onOrientation);
    addEventListener('devicemotion', onMotion);
    const isThere = await new Promise((resolve) => {
      onFirst = () => resolve(true);
      setTimeout(resolve, FIRST_EVENT_MS, false);
    });
    if (id !== lastOpening) return;
    onFirst = null;
    if (!isThere) {
      isAbsent = !answers.includes('prompt'); // nobody has decided yet
      close(); // and the simulator, if there is one, takes over
      throw new DOMException('no motion sensors', 'NotFoundError');
    }
  }

  function close() {
    lastOpening++;
    onFirst?.();
    onFirst = null;
    removeEventListener('deviceorientation', onOrientation);
    removeEventListener('devicemotion', onMotion);
    hasOrientation = false;
    down = null;
    for (const name of ['gravity', 'tilt', 'accel', 'heading']) memory[name].fill(0);
    if (pose) simulate(pose);
  }

  // x and y: tilt, -1..1
  function simulate({ x, y, heading }) {
    pose = { x, y, heading };
    const [right, below] = [x, y].map((tilt) => Math.tan(clamp(tilt) * FULL_TILT));
    memory.gravity.set(unit([right, below, 1]));
    memory.tilt.set([x, y]);
    memory.heading[0] = round(heading);
  }

  function shake() {
    Atomics.add(memory.shakes, 0, 1);
    const end = performance.now() + 400;
    const timer = setInterval(() => {
      const isOver = performance.now() > end;
      memory.accel.set([0, 0, 0].map(() => (isOver ? 0 : (Math.random() - 0.5) * 50)));
      if (isOver) clearInterval(timer);
    }, 30);
  }

  return { open, close, simulate, shake, get isSimulated() { return Boolean(pose); } };
}

function vectorOf(values) {
  if (!values || values.x === null || values.x === undefined) return null;
  return [values.x, values.y, values.z];
}
