cls()
thick(3)
let px = mouse.x
let py = mouse.y
while (true) {
  fade(0.05)
  line(px, py, mouse.x, mouse.y)
  px = mouse.x
  py = mouse.y
  frame()
}
