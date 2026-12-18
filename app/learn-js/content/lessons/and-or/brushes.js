cls()
let brush = "dot"
while (true) {
  const k = key()
  if (k === "1") {
    brush = "dot"
  } else if (k === "2") {
    brush = "box"
  } else if (k === "3") {
    brush = "line"
  }
  if (mouse.down) {
    color(rnd(360))
    if (brush === "dot") {
      circle(mouse.x, mouse.y, 10)
    } else if (brush === "box") {
      rect(mouse.x, mouse.y, 20, 20)
    } else {
      line(mouse.x - 20, mouse.y, mouse.x + 20, mouse.y)
    }
  }
  frame()
}
