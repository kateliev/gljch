cls()
while (true) {
  if (mouse.down) {
    color("yellow")
  } else {
    color("gray")
  }
  circle(mouse.x, mouse.y, 20)
  frame()
}
