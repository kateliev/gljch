cls()
let y = H / 2
while (true) {
  cls()
  if (held("ArrowUp")) {
    y = y - 6
  }
  if (held("ArrowDown")) {
    y = y + 6
  }
  circle(W / 2, y, 30)
  frame()
}
