// Drop a picture on the screen first, or run another example before this one.
// grab() is whatever was on the screen when the program started.
resolution(0.25) // every pixel is worked out here, so fewer is faster
image(grab(), 0, 0)
const from = ctx.getImageData(0, 0, W, H)
const to = ctx.createImageData(W, H)
const cx = W / 2, cy = H / 2
const r = Math.min(W, H) * 0.6

while (true) {
  const twist = Math.sin(time()) * 5
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // Turn each pixel around the middle: the closer, the more.
      const dx = x - cx, dy = y - cy
      const near = Math.max(0, 1 - Math.hypot(dx, dy) / r)
      const a = near * near * twist
      const u = Math.round(cx + dx * Math.cos(a) - dy * Math.sin(a))
      const v = Math.round(cy + dx * Math.sin(a) + dy * Math.cos(a))
      const i = (Math.min(H - 1, Math.max(0, v)) * W + Math.min(W - 1, Math.max(0, u))) * 4
      const o = (y * W + x) * 4
      to.data[o] = from.data[i]
      to.data[o + 1] = from.data[i + 1]
      to.data[o + 2] = from.data[i + 2]
      to.data[o + 3] = 255
    }
  ctx.putImageData(to, 0, 0)
  frame()
}

// DARE: put the middle of the twirl under the mouse.
// DARE: use pic() instead of grab(): only the picture you dropped, at its own size.
