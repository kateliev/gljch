// The full-window canvas. It only shows what a program sends; nothing here
// ever clears it, so the mess stays between runs.

const RESIZE_DELAY_MS = 120;

// onResize(width, height) is also called at the start.
export function createScreen(canvas, { onResize }) {
  const ctx = canvas.getContext('2d');
  let pending = null;

  function show(image) {
    pending?.close();
    pending = image;
  }

  function draw() {
    if (pending) {
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(pending, 0, 0, canvas.width, canvas.height);
      pending.close();
      pending = null;
    }
    requestAnimationFrame(draw);
  }

  // A resize stretches the old picture into the new shape.
  function fit() {
    const { innerWidth: width, innerHeight: height } = window;
    onResize(width, height);
    if (canvas.width === width && canvas.height === height) return;
    const old = document.createElement('canvas');
    old.width = canvas.width;
    old.height = canvas.height;
    old.getContext('2d').drawImage(canvas, 0, 0);
    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(old, 0, 0, width, height);
  }

  async function snapshot() {
    fit();
    // Include a frame that has arrived but is not drawn yet.
    const image = await createImageBitmap(pending ?? canvas).catch(() => null);
    return { image, width: canvas.width, height: canvas.height };
  }

  let timer;
  addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(fit, RESIZE_DELAY_MS);
  });
  fit();
  requestAnimationFrame(draw);

  return { show, snapshot };
}
