cls()
function flower(x, y) {
  color("pink")
  circle(x - 20, y, 15)
  circle(x + 20, y, 15)
  circle(x, y - 20, 15)
  circle(x, y + 20, 15)
  color("yellow")
  circle(x, y, 12)
}

Flower(200, 200)
