cls()
const drops = []
for (let i = 0; i < 100; i++) {
  drops.push({ x: rnd(W), y: rnd(H) })
}
color("skyblue")
while (true) {
  fade(0.3)
  for (const d of drops) {
    d.y = d.y + 8
    if (d.y > H) {
      d.y = 0
    }
    rect(d.x, d.y, 2, 12)
  }
  frame()
}
