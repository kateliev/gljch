cls()
color("white")
thick(3)
const s = 28

for (let y = 0; y < H; y += s)
  for (let x = 0; x < W; x += s) {
    if (rnd(2)) line(x, y, x + s, y + s)
    else line(x + s, y, x, y + s)
    wait(1)
  }

// DARE: change the colour on every row.
// DARE: add a third kind of line, and see if it is still a maze.
