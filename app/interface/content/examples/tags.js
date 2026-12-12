const name = "YOUR NAME"

while (true) {
  color(rnd(360))
  size(20 + rnd(140))
  ctx.save()
  ctx.translate(rnd(W), rnd(H))
  ctx.rotate(rnd() - 0.5)
  text(name, 0, 0)
  ctx.restore()
  wait(80)
}
