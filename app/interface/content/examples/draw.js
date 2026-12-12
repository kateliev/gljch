// Hold the mouse button down and draw. On a phone, use a finger.
cls()
thick(8)
let x, y
let wasDown = false

while (true) {
  if (mouse.down && wasDown) {
    color(time() * 90 % 360)
    line(x, y, mouse.x, mouse.y)
  }
  wasDown = mouse.down
  x = mouse.x
  y = mouse.y
  frame()
}

// DARE: draw the same line upside down on the other side of the screen.
// DARE: make the line thicker the faster you move.
