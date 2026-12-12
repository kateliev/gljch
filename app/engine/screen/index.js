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

  function show(image) {
    pending?.close();
    pending = image;
  }

  function drawPending() {
    if (!pending) return;
    above.globalCompositeOperation = 'copy';
    above.drawImage(pending, 0, 0, upper.width, upper.height);
    pending.close();
    pending = null;
    isPainted = true;
  }

  function draw() {
    drawPending();
    requestAnimationFrame(draw);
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

  // A resize stretches the old picture into the new shape.
  function fit() {
    const { innerWidth: width, innerHeight: height } = window;
    onResize(width, height);
    if (lower.width === width && lower.height === height) return;
    for (const canvas of [lower, upper]) {
      const old = document.createElement('canvas');
      old.width = canvas.width;
      old.height = canvas.height;
      old.getContext('2d').drawImage(canvas, 0, 0);
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(old, 0, 0, width, height);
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
    let timer = requestAnimationFrame(function next() {
      drawOn(canvas);
      timer = requestAnimationFrame(next);
    });
    return { stream, stop: () => cancelAnimationFrame(timer) };
  }

  let timer;
  addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(fit, RESIZE_DELAY_MS);
  });
  fit();
  requestAnimationFrame(draw);

  return { show, settle, size, picture, film };
}
