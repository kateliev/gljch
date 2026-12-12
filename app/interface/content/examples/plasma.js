let t = 0
const s = 16

while (true) {
  for (let y = 0; y < H; y += s)
    for (let x = 0; x < W; x += s) {
      const v = Math.sin(x / 90 + t) + Math.sin(y / 60 - t)
              + Math.sin((x + y) / 130 + t / 2)
      color(hue(v * 60 + t * 30, 90, 50))
      rect(x, y, s, s)
    }
  t += 0.05
  frame()
}

// DARE: make s much bigger. When does it stop looking like liquid?
// DARE: swap one Math.sin for Math.tan.
