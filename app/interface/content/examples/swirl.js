// Put a finger on your nose. On a computer, hold the mouse button down.
resolution(0.25) // every pixel is worked out here, so fewer is faster
let twist = 0
let cx = W / 2, cy = H / 2

while (true) {
  const [finger] = touches
  if (finger) { cx = finger.x; cy = finger.y }
  twist += ((finger ? 4 : 0) - twist) * 0.1

  const from = camPixels()
  const to = ctx.createImageData(W, H)
  const r = Math.min(W, H) * 0.6
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // Turn each pixel around the finger: the closer, the more.
      const dx = x - cx, dy = y - cy
      const near = Math.max(0, 1 - Math.hypot(dx, dy) / r)
      const a = near * near * twist
      const u = (cx + dx * Math.cos(a) - dy * Math.sin(a)) / W
      const v = (cy + dx * Math.sin(a) + dy * Math.cos(a)) / H
      const column = Math.min(camW - 1, Math.max(0, Math.floor(u * camW)))
      const row = Math.min(camH - 1, Math.max(0, Math.floor(v * camH)))
      const i = (row * camW + column) * 4
      const o = (y * W + x) * 4
      to.data[o] = from[i]
      to.data[o + 1] = from[i + 1]
      to.data[o + 2] = from[i + 2]
      to.data[o + 3] = 255
    }
  ctx.putImageData(to, 0, 0)
  frame()
}

// DARE: twist the other way.
// DARE: make a balloon instead: near the finger, look closer to its middle.
