// The whole window, in two layers. What the running program paints is on the
// upper one, which is clear wherever it has not painted: the interface may lie
// between the two. The lower one shows a part of the wall (wall.js), where the
// pictures of earlier programs are. Nothing here ever clears them, so the mess
// stays between runs. Between runs, the screen can be moved over the wall.

import { createWall, wallSide } from './wall.js';

const RESIZE_DELAY_MS = 120;

// onResize(width, height) is also called at the start.
export function createScreen({ lower, upper }, { onResize }) {
  const below = lower.getContext('2d');
  const above = upper.getContext('2d');
  const wall = createWall(wallSide(window.screen.width, window.screen.height, innerWidth, innerHeight));
  let view = { x: 0, y: 0 }; // where on the wall the top left corner of the screen is
  let pending = null;
  let isPainted = false; // whether there is anything on the upper layer
  let rafId = 0;
  let moveRaf = 0;

  function show(image) {
    pending?.close();
    pending = image;
    if (!rafId) rafId = requestAnimationFrame(draw);
  }

  function drawPending() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (!pending) return;
    above.globalCompositeOperation = 'copy';
    above.drawImage(pending, 0, 0, upper.width, upper.height);
    pending.close();
    pending = null;
    isPainted = true;
  }

  function draw() {
    rafId = 0;
    drawPending();
  }

  // The program is over, or its user has had enough: what it painted joins the
  // rest of the mess.
  function settle() {
    drawPending();
    if (!isPainted) return;
    isPainted = false;
    wall.paint(upper, view.x, view.y);
    above.clearRect(0, 0, upper.width, upper.height);
    showWall();
  }

  function showWall() {
    if (moveRaf) {
      cancelAnimationFrame(moveRaf);
      moveRaf = 0;
    }
    below.globalCompositeOperation = 'source-over';
    wall.show(below, view.x, view.y);
  }

  // The screen stays on the wall. A wall smaller than the screen sits in its middle.
  function clamp(at, length) {
    if (length >= wall.side) return Math.round((wall.side - length) / 2);
    return Math.min(Math.max(Math.round(at), 0), wall.side - length);
  }

  function lookAt(x, y) {
    view = { x: clamp(x, lower.width), y: clamp(y, lower.height) };
  }

  // Only between runs: a program's paint does not move along.
  function move(dx, dy) {
    settle();
    lookAt(view.x - dx, view.y - dy);
    moveRaf ||= requestAnimationFrame(showWall);
  }

  function home() {
    settle();
    lookAt((wall.side - lower.width) / 2, (wall.side - lower.height) / 2);
    showWall();
  }

  // A picture from outside becomes paint on the wall, as big as it is, with its
  // middle at a spot on the screen, or in the middle of the screen. Only one
  // bigger than the whole wall is made smaller. A running program goes on over it.
  function paste(image, at = { x: lower.width / 2, y: lower.height / 2 }) {
    const fitting = fit(image, wall.side);
    wall.paint(fitting, view.x + at.x - fitting.width / 2, view.y + at.y - fitting.height / 2);
    if (fitting !== image) fitting.width = fitting.height = 0;
    showWall();
  }

  // The mess as it is now, for a program that wants to work on it. What the
  // program before painted is in it once it has settled.
  function mess() {
    return createImageBitmap(lower);
  }

  // A resize shows more or less of the wall, around the same middle. The paint
  // of a running program is stretched into the new shape, as its own canvas is.
  function resize() {
    const { innerWidth: width, innerHeight: height } = window;
    onResize(width, height);
    if (lower.width === width && lower.height === height) return;
    drawPending();
    const old = document.createElement('canvas');
    old.width = upper.width;
    old.height = upper.height;
    old.getContext('2d').drawImage(upper, 0, 0);
    upper.width = width;
    upper.height = height;
    above.drawImage(old, 0, 0, width, height);
    old.width = old.height = 0;
    const middle = { x: view.x + lower.width / 2, y: view.y + lower.height / 2 };
    lower.width = width;
    lower.height = height;
    lookAt(middle.x - width / 2, middle.y - height / 2);
    showWall();
  }

  function size() {
    resize();
    return { width: lower.width, height: lower.height };
  }

  // Both layers as one, without the interface
  function drawOn(canvas) {
    const { width, height } = lower;
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(lower, 0, 0);
    ctx.drawImage(upper, 0, 0);
    return canvas;
  }

  function picture() {
    drawPending(); // it may have arrived just now
    return drawOn(document.createElement('canvas'));
  }

  // A stream of the same, until stop().
  function film(frames) {
    const canvas = picture();
    const stream = canvas.captureStream(frames);
    const minGap = (1000 / frames) * 0.9;
    let last = performance.now();
    let filmRaf = requestAnimationFrame(function next(now) {
      if (now - last >= minGap) {
        last = now;
        drawPending();
        drawOn(canvas);
      }
      filmRaf = requestAnimationFrame(next);
    });
    return { stream, stop: () => cancelAnimationFrame(filmRaf) };
  }

  let timer;
  addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(resize, RESIZE_DELAY_MS);
  });
  resize();
  home();

  return { show, settle, move, home, paste, mess, size, picture, film };
}

// A smaller copy of a picture that does not fit, keeping its shape
function fit(image, side) {
  const scale = Math.min(1, side / image.width, side / image.height);
  if (scale === 1) return image;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(image.width * scale));
  canvas.height = Math.max(1, Math.floor(image.height * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}
