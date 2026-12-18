cls()
while (true) {
  cls()
  if (mouse.x > 100 && mouse.x < 300 && mouse.y > 100 && mouse.y < 200) {
    color("lime")
  } else {
    color("gray")
  }
  rect(100, 100, 200, 100)
  frame()
}
