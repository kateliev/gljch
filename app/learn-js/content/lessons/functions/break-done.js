let circle = 5
cls()
function star(x, y) {
  color("yellow")
  circle(x, y, 10)
  color("white")
  circle(x, y, 4)
}

star(100, 200)
star(300, 150)
star(500, 250)
