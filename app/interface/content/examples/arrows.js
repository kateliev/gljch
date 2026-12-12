// Steer with the arrow keys. Space changes the colour.
let x = W / 2, y = H / 2
color("hotpink")

while (true) {
  if (held("ArrowLeft")) x -= 6
  if (held("ArrowRight")) x += 6
  if (held("ArrowUp")) y -= 6
  if (held("ArrowDown")) y += 6
  if (key() === " ") color(rnd(360))
  fade(0.03)
  circle(x, y, 14)
  frame()
}

// DARE: come out on the left after you leave on the right.
// DARE: add a second dot for a friend, with W, A, S and D.
