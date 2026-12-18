cls()
let x = 0
let dx = 6
while (true) {
  cls()
  circle(x, H / 2, 40)
  x = x + dx
  if (x > W) {
    dx = -6
  }
  if (x < 0) {
    dx = 6
  }
  frame()
}
