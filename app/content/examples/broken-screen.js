// Needs Screen overwrite on (it starts on; F2 switches it).
// The ui commands change the lines and shadows, never the text. Esc puts them back.
let t = 0

while (true) {
  ui.color(hue(t * 30))
  ui.wiggle(3 + Math.sin(t) * 3)
  ui.glitch(rnd(12) ? 0 : 60)
  ui.hatch(t * 50, 2, 6)
  t += 0.04
  frame()
}
