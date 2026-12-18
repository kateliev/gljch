cls()
let x = 0
while (true) {
  cls()
  circle(x, H / 2, 40)
  x = x + 6
  if (x > W) {
    x = 0
  }
  frame()
}
