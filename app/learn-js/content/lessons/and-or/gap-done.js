cls()
while (true) {
  if (!mouse.down) {
    fade(0.1)
  }
  color(rnd(360))
  circle(mouse.x, mouse.y, 20)
  frame()
}
