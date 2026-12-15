// The whole window, in two layers. What the running program paints is on the
// upper one, which is clear wherever it has not painted: the interface may lie
// between the two. Pictures of earlier programs are on the lower one. Nothing
// here ever clears them, so the mess stays between runs.

const RESIZE_DELAY_MS = 120;

// onResize(width, height) is also called at the start.
export function createScreen({ lower, upper }, { onResize }) {
  const below = lower.getContext('2d');
  const above = upper.getContext('2d');
  let pending = null;
  let isPainted = false; // whether there is anything on the upper layer
  let rafId = 0;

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
    below.drawImage(upper, 0, 0);
    above.clearRect(0, 0, upper.width, upper.height);
  }

  // A picture from outside joins the mess, as big as fits, in the middle.
  // A running program goes on over it.
  function paste(image) {
    const scale = Math.min(lower.width / image.width, lower.height / image.height);
    const w = image.width * scale;
    const h = image.height * scale;
    below.drawImage(image, (lower.width - w) / 2, (lower.height - h) / 2, w, h);
  }

  // The mess as it is now, for a program that wants to work on it. What the
  // program before painted is in it once it has settled.
  function mess() {
    return createImageBitmap(lower);
  }

  // A resize stretches the old picture into the new shape.
  function fit() {
    const { innerWidth: width, innerHeight: height } = window;
    onResize(width, height);
    if (lower.width === width && lower.height === height) return;
    drawPending();
    for (const canvas of [lower, upper]) {
      const old = document.createElement('canvas');
      old.width = canvas.width;
      old.height = canvas.height;
      old.getContext('2d').drawImage(canvas, 0, 0);
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(old, 0, 0, width, height);
      old.width = old.height = 0;
    }
  }

  function size() {
    fit();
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
    timer = setTimeout(fit, RESIZE_DELAY_MS);
  });
  fit();

  return { show, settle, paste, mess, size, picture, film };
}
