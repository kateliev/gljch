// Turn on Screen overwrite (F2), then run.
const me = source()
for (let i = 0; i < 300; i++) {
  color(rnd(360))
  size(16 + rnd(60))
  text(me[rnd(me.length)], rnd(W), rnd(H))
  if (i % 50 === 0) { editor.shake(300); editor.tilt(rnd(20) - 10) }
  wait(10)
}
editor.invert()
editor.glitch(1500)
