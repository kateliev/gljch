cls()
const colours = ["red", "blue"]
for (const c of colours) {
  color(c)
  circle(rnd(W), rnd(H), 40)
}
