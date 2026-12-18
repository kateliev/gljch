cls()
blend("add")
while (true) {
  fade(0.1)
  const a = time() * 2
  circle(W / 2 + Math.cos(a) * 200, H / 2 + Math.sin(a) * 200, 30)
  frame()
}
