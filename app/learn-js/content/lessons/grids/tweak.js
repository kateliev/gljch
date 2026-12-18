cls()
const s = 40
for (let y = 0; y < H; y = y + s) {
  for (let x = 0; x < W; x = x + s) {
    color(rnd(360))
    circle(x, y, 6)
  }
}
