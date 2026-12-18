cls()
function house(x, y) {
  color("tan")
  rect(x, y, 100, 80)
  color("brown")
  line(x, y, x + 50, y - 50)
  line(x + 50, y - 50, x + 100, y)
}

house(50, 300)
house(200, 300)
house(350, 300)
