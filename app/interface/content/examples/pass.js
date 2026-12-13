// Tap to slingshot a spark off the top of the screen with a droid warble.
// Run this on two phones in the same room and pass sparks through the air!
blend("add")
const sparks = [{ x: W / 2, y: H * 0.75, vx: 3, vy: -7, h: rnd(360) }]

while (true) {
  fade(0.08)

  if (tapped()) {
    sparks.push({ x: mouse.x, y: mouse.y, vx: (rnd() - 0.5) * 10, vy: -9 - rnd(5), h: rnd(360) })
  }

  const incoming = chirp.hear()
  if (Array.isArray(incoming) && incoming.length >= 4) {
    sparks.push({ x: (1 - incoming[0]) * W, y: 12, vx: -incoming[1], vy: Math.abs(incoming[2]), h: incoming[3] })
  }

  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]
    s.x += s.vx
    s.y += s.vy
    if (s.x < 12 || s.x > W - 12) s.vx *= -1
    if (s.y > H - 12) s.vy = -Math.abs(s.vy) * 0.9

    color(hue(s.h, 100, 60))
    circle(s.x, s.y, 14)
    color(hue(s.h + 40, 100, 80))
    circle(s.x, s.y, 6)

    if (s.y < -12) {
      chirp.send([s.x / W, s.vx, s.vy, s.h])
      sparks.splice(i, 1)
    }
  }
  frame()
}

// DARE: add chirp.mode("ghost") at the top to pass sparks silently, above human hearing.
// DARE: bounce a spark back off a paddle at the bottom to turn this into two-phone Pong.
