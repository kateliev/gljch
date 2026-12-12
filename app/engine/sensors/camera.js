// What the camera sees, about 30 times a second, small enough to play with.
//
// Every picture is cut to the shape of the screen, so that image(cam(), 0, 0, W, H)
// never stretches a face, and a place in the picture is the same place on the
// screen.

import { cameraSize, USUAL_CAMERA_WIDTH } from './layout.js';
import { askFor } from './media.js';

const FRAME_MS = 1000 / 31; // at least this long between two pictures
const FIRST_PICTURE_MS = 3000;

export function createCamera(memory) {
  const video = document.createElement('video');
  video.muted = video.playsInline = true;
  // Safari stops a video that is nowhere on the page.
  video.style.cssText = 'position: fixed; width: 1px; height: 1px; opacity: 0; pointer-events: none';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  let wanted = { facing: 'user', w: USUAL_CAMERA_WIDTH };
  let track = null;
  let facing = null; // which way the open camera looks
  let lose = null;
  let timer = 0;
  let lastGrab = 0;
  let isFresh = true; // whether the video has a picture we have not seen
  let waiting = []; // for the next picture
  let lastOpening = 0;
  let isOpen = false; // or about to be

  async function open(onLost) {
    const id = ++lastOpening;
    isOpen = true;
    lose = onLost;
    facing = wanted.facing;
    const next = await askFor('video', {
      facingMode: { ideal: facing },
      ...sizeFor(wanted.w),
      frameRate: { ideal: 30 },
    }).catch((error) => {
      if (id === lastOpening) isOpen = false;
      throw error;
    });
    if (id !== lastOpening) return next.stop(); // too late: closed, or opened again
    stopTrack();
    track = next;
    track.onended = onLost; // unplugged, or no longer allowed
    video.srcObject = new MediaStream([track]);
    document.body.append(video);
    await video.play().catch(() => {}); // then no picture comes, and that is all
    if (id !== lastOpening) return;
    watchVideo();
    cancelAnimationFrame(timer);
    timer = requestAnimationFrame(look);
    await nextPicture();
  }

  const sizeFor = (w) => (w > USUAL_CAMERA_WIDTH ? { width: { ideal: 1280 }, height: { ideal: 960 } } : { width: { ideal: 640 }, height: { ideal: 480 } });

  // Where the browser says so, no picture is taken twice.
  function watchVideo() {
    if (!video.requestVideoFrameCallback) return;
    isFresh = false;
    const id = track;
    const seen = () => {
      isFresh = true;
      if (track === id) video.requestVideoFrameCallback(seen);
    };
    video.requestVideoFrameCallback(seen);
  }

  function look(time) {
    timer = requestAnimationFrame(look);
    if (!isFresh || time - lastGrab < FRAME_MS || video.readyState < 2) return;
    lastGrab = time;
    if (video.requestVideoFrameCallback) isFresh = false;
    grab();
  }

  function grab() {
    const [w, h] = cameraSize(wanted.w, innerWidth, innerHeight);
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });

    const { videoWidth, videoHeight } = video;
    const scale = Math.max(w / videoWidth, h / videoHeight);
    const [cutW, cutH] = [w / scale, h / scale];
    // People expect a mirror when they see themselves.
    if (facing === 'user') ctx.setTransform(-1, 0, 0, 1, w, 0);
    else ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(video, (videoWidth - cutW) / 2, (videoHeight - cutH) / 2, cutW, cutH, 0, 0, w, h);

    // Two pictures take turns: one to read while the other is written.
    const turn = (memory.pictureCount[0] + 1) & 1;
    memory.pictures[turn].set(ctx.getImageData(0, 0, w, h).data);
    memory.pictureSizes.set([w, h], turn * 2);
    Atomics.add(memory.pictureCount, 0, 1);
    Atomics.notify(memory.pictureCount, 0);
    stopWaiting();
  }

  function stopWaiting() {
    for (const resolve of waiting) resolve();
    waiting = [];
  }

  function nextPicture() {
    return Promise.race([
      new Promise((resolve) => { waiting.push(resolve); }),
      new Promise((resolve) => setTimeout(resolve, FIRST_PICTURE_MS)),
    ]);
  }

  function stopTrack() {
    if (!track) return;
    track.onended = null;
    track.stop();
    track = null;
  }

  function close() {
    lastOpening++;
    isOpen = false;
    stopWaiting();
    cancelAnimationFrame(timer);
    stopTrack();
    video.srcObject = null;
    video.remove();
  }

  // { facing: 'user' or 'environment', w }. Resolves when the pictures are like that.
  async function configure({ facing: way = wanted.facing, w = wanted.w }) {
    const before = wanted;
    wanted = { facing: way === 'environment' ? way : 'user', w: Number(w) || USUAL_CAMERA_WIDTH };
    if (!isOpen) return;
    if (wanted.facing !== facing) {
      stopTrack(); // phones open only one at a time
      await open(lose).catch(lose);
    } else if (wanted.w !== before.w) {
      if (sizeFor(wanted.w).width.ideal !== sizeFor(before.w).width.ideal) await track?.applyConstraints(sizeFor(wanted.w)).catch(() => {});
      if (track) await nextPicture();
    }
  }

  return {
    open,
    close,
    configure,
    get hasTorch() { return Boolean(track?.getCapabilities?.().torch); },
    setTorch(on) { if (this.hasTorch) track.applyConstraints({ advanced: [{ torch: Boolean(on) }] }).catch(() => {}); },
  };
}
