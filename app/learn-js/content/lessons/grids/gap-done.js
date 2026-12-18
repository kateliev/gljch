cls()
color("cyan")
for (let y = 20; y < H; y += 60) {
  for (let x = 20; x < W; x += 60) {
    rect(x, y, 40, 40)
  }
}
