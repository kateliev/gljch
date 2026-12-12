const words = ["ONE", "TWO", "THREE", "FOUR"]
let beat = 0
size(W / 6)

while (true) {
  cls(hue(beat * 90, 70, 18))
  if (beat % 4 === 0) sound(55, 180, "sine", 0.5)
  else noise(30, 0.08)
  color(hue(beat * 90 + 180))
  text(words[beat % 4], W * 0.06, H * 0.62)
  beat++
  wait(300)
}

// DARE: add a crazy drum fill on every 16th beat.
// DARE: make it faster and faster until it falls apart.
