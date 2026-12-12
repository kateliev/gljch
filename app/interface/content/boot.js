// The first picture. Runs once on load, as an ordinary gljch program.
cls()
const s = W / 6
const layers = 14
const step = s / 20

ctx.font = s + 'px "Press Start 2P", monospace'
ctx.textBaseline = "alphabetic"
ctx.lineWidth = 2

for (let i = layers; i >= 0; i--) {
  const x = W / 12 + (i - layers / 2) * step
  const y = H * 0.95 - i * H / 18
  ctx.fillStyle = "black"
  ctx.strokeStyle = i ? hue(i * 24) : "white"
  ctx.fillText("gljch", x, y)
  ctx.strokeText("gljch", x, y)
}
