cls()
const ball = { x: 300, y: 100, dy: 0 }
while (true) {
  cls()
  circle(ball.x, ball.y, 30)
  ball.dy = ball.dy + 0.5
  ball.y = ball.y + ball.dy
  if (ball.y > H - 30) {
    ball.dy = -ball.dy
  }
  frame()
}
