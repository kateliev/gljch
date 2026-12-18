cls()
const ball = { x: W / 2, y: 0, dy: 0 }
while (true) {
  fade(0.2)
  circle(ball.x, ball.y, 20)
  ball.dy = ball.dy + 0.1
  ball.y = ball.y + ball.dy
  frame()
}
