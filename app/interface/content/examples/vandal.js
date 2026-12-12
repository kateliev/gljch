// Best with Screen overwrite on (it starts on; F2 switches it): the spray covers the code.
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

// DARE: make it so bad that nobody can read the code.
// DARE: spray a secret message instead.
