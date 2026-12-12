const g = ctx.createLinearGradient(0, 0, W, H)
g.addColorStop(0, "magenta")
g.addColorStop(1, "cyan")
ctx.fillStyle = g
ctx.fillRect(0, 0, W, H)

ctx.font = '96px "Press Start 2P"'
ctx.fillStyle = "black"
ctx.fillText("NO DSL", 60, H / 2)
frame()

// DARE: add a third colour to the gradient.
// DARE: tilt the words with ctx.rotate().
