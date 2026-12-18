cls()
const dots = []
while (true) {
  dots.push(rnd(W))
  cls()
  for (const x of dots) {
    circle(x, H / 2, 5)
  }
  frame()
}
