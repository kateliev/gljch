cls()
while (true) {
  fade(0.1)
  circle(W / 2, H / 2 + Math.sin(time()) * 150, 30)
  frame()
}
