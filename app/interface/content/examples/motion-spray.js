// Paint lands wherever something moves. Wave at the camera.
cls()

while (true) {
  for (let i = 0; i < 400; i++) {
    const u = rnd(), v = rnd()
    const m = motionAt(u, v)
    if (m < 0.15) continue
    color(hue(time() * 30 + u * 90, 100, 60, 0.7))
    circle(u * W, v * H, 2 + m * rnd(22))
  }

  const middle = motionCenter() // null while nothing moves
  if (middle) {
    color("white")
    circle(middle.x, middle.y, motion() * 40, false)
  }
  fade(0.006)
  frame()
}

// DARE: let the paint drip.
// DARE: play a sound that gets higher the further up you wave.
