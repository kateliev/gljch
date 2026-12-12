// Tilt the phone and the sand runs downhill.
// On a computer, hold Shift and move the mouse.
orientationLock() // or the screen turns with the phone
const s = 12
const grains = []
const taken = new Set()
const place = (x, y) => x + "," + y
const isFree = (x, y) => x >= 0 && y >= 0 && x < W / s - 1 && y < H / s - 1 && !taken.has(place(x, y))

while (true) {
  const top = { x: rnd(W / s), y: rnd(H / s), c: time() * 40 }
  if (grains.length < 1200 && isFree(top.x, top.y)) {
    taken.add(place(top.x, top.y))
    grains.push(top)
  }
  cls()
  for (const g of grains) {
    // Straight down, if there is room. If not, to one side of it.
    let dx = Math.round(gravity.x * 1.5 + rnd() - 0.5)
    let dy = Math.round(gravity.y * 1.5 + rnd() - 0.5)
    if (!isFree(g.x + dx, g.y + dy)) {
      const side = rnd(2) ? 1 : -1
      const was = dx
      dx = Math.sign(dx - dy * side)
      dy = Math.sign(dy + was * side)
    }
    if (isFree(g.x + dx, g.y + dy)) {
      taken.delete(place(g.x, g.y))
      g.x += dx
      g.y += dy
      taken.add(place(g.x, g.y))
    }
    color(g.c)
    rect(g.x * s, g.y * s, s - 1, s - 1)
  }
  frame()
}

// DARE: pour from your finger instead: mouse.x / s is the column under it.
// DARE: turn the sand into smoke. What is the opposite of gravity.y?
