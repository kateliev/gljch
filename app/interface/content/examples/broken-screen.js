// The ui commands change the lines, shadows and filled buttons, never the text. Esc puts them back.
let t = 0

while (true) {
  ui.color(hue(t * 30))
  ui.wiggle(3 + Math.sin(t) * 3)
  ui.glitch(rnd(12) ? 0 : 60)
  ui.hatch(t * 50, 2, 6)
  t += 0.04
  frame()
}

// DARE: make the lines grow and shrink with ui.thick().
// DARE: look normal for 5 seconds, and only then break. time() knows how long it has been.
