cls()
for (let y = 0; y < 240; y += 60) {
  for (let x = 0; x < 240; x += 60) {
    color(rnd(360))
    rect(x, y, 56, 56)
  }
}
