blend("add")
let t = 0

while (true) {
  fade(0.08)
  for (let i = 0; i < 12; i++) {
    const a = t + i * Math.PI / 6
    color(hue(i * 30 + t * 40))
    circle(W / 2 + Math.cos(a * 1.3) * W / 3,
           H / 2 + Math.sin(a) * H / 3, 26)
  }
  t += 0.02
  frame()
}
