// Spray a real wall, and nobody gets angry. Point the phone at one.
// Tap something to take its colour. Then drag your finger: that is the can.
camera({ facing: "environment", w: 640 })
const paint = new OffscreenCanvas(W, H) // the tags, on a layer of their own
const can = paint.getContext("2d")
const drips = []
let last = null
let isRecording = false
can.fillStyle = "hotpink"

while (true) {
  if (tapped()) can.fillStyle = camColor(mouse.x / W, mouse.y / H)

  const [finger] = touches
  if (finger) {
    if (!isRecording) record(10)
    isRecording = true
    last ??= finger
    for (let i = 0; i < 90; i++) {
      const t = rnd(), a = rnd() * Math.PI * 2, d = rnd() * 22
      const x = last.x + (finger.x - last.x) * t + Math.cos(a) * d
      const y = last.y + (finger.y - last.y) * t + Math.sin(a) * d
      can.fillRect(x, y, 3, 3)
    }
    if (rnd(12) === 0) drips.push({ x: finger.x, y: finger.y, left: rnd(90), c: can.fillStyle })
  }
  last = finger

  const now = can.fillStyle
  for (const drip of drips) {
    if (drip.left-- <= 0) continue
    can.fillStyle = drip.c
    can.fillRect(drip.x, drip.y++, 3, 3)
  }
  can.fillStyle = now

  image(cam(), 0, 0, W, H)
  image(paint, 0, 0, W, H)
  frame()
}

// DARE: use torch() and tag something in the dark.
// DARE: a fat can and a thin can. What could switch between them?
