cls()
thick(6)
while (true) {
  color(rnd(360))
  if (mouse.down) {
    circle(mouse.x, mouse.y, 10)
  }
  frame()
}
