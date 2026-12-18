cls()
let x = W / 2
while (true) {
  cls()
  if (held("ArrowLeft")) {
    x = x - 6
  }
  if (held("ArrowRight")) {
    x = x + 6
  }
  circle(x, H / 2, 30)
  frame()
}
