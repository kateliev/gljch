cls()
while (true) {
  if (___mouse.down) {
    fade(0.1)
  }
  color(rnd(360))
  circle(mouse.x, mouse.y, 20)
  frame()
}
