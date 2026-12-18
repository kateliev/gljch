cls()
const dots = []
while (true) {
  dots.push(mouse.x)
  if (dots.length > 40) {
    dots.shift()
  }
  cls()
  let y = 0
  for (const x of dots) {
    circle(x, y, 8)
    y = y + 10
  }
  frame()
}
