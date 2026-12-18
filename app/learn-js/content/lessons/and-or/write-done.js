cls()
while (true) {
  const over = mouse.x > 100 && mouse.x < 300 && mouse.y > 100 && mouse.y < 180
  if (over && mouse.down) {
    color("yellow")
  } else if (over) {
    color("lime")
  } else {
    color("gray")
  }
  rect(100, 100, 200, 80)
  frame()
}
