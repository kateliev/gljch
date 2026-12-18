cls()
thick(4)
let x = mouse.x
let y = mouse.y
while (true) {
  if (mouse.down) {
    line(x, y, mouse.x, mouse.y)
  }
  x = mouse.x
  y = mouse.y
  frame()
}
