// Clap! Or play something with a good beat. Say yes to the microphone.
blend("add")

function burst(x, y, r, h) {
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12 + rnd()
    const d = r * (0.4 + rnd())
    color(hue(h + rnd(50)))
    circle(x + Math.cos(a) * d, y + Math.sin(a) * d, r / 8)
    line(x, y, x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
}

while (true) {
  fade(0.07)
  if (beat()) burst(rnd(W), rnd(H), 40 + mic() * 400, rnd(360))

  const bands = fft() // 32 numbers, from the lowest sounds to the highest
  for (let i = 0; i < bands.length; i++) {
    color(hue(i * 11, 90, 40))
    rect(i * W / 32, H, W / 32 - 2, -bands[i] * H / 4)
  }
  frame()
}

// DARE: let bass() and treble() have shapes of their own.
// DARE: whistle. Can you move something up and down with your voice?
