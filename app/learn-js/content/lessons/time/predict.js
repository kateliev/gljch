cls()
while (true) {
  fade(0.1)
  circle(W / 2 + Math.sin(time()) * 200, H / 2 + Math.cos(time()) * 200, 30)
  frame()
}
