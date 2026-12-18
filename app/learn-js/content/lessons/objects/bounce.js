cls()
const ball = { x: 0, y: 100, dx: 5, dy: 3 }
while (true) {
  fade(0.2)
  circle(ball.x, ball.y, 20)
  ball.x = ball.x + ball.dx
  ball.y = ball.y + ball.dy
  if (ball.x < 0 || ball.x > W) {
    ball.dx = -ball.dx
  }
  if (ball.y < 0 || ball.y > H) {
    ball.dy = -ball.dy
  }
  frame()
}
