cls()
const sparks = []
while (true) {
  sparks.push({ x: W / 2, y: H / 2, dx: rnd(11) - 5, dy: -rnd(15), c: rnd(360) })
  if (sparks.length > 300) {
    sparks.shift()
  }
  fade(0.1)
  for (const s of sparks) {
    s.x = s.x + s.dx
    s.dy = s.dy + ___
    s.y = s.y + s.dy
    color(s.c)
    circle(s.x, s.y, 4)
  }
  frame()
}
