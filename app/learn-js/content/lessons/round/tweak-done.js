cls()
for (let i = 0; i < 12; i++) {
  const a = i * Math.PI / 6
  circle(W / 2 + Math.cos(a) * 200, H / 2 + Math.sin(a) * 120, 20)
}
