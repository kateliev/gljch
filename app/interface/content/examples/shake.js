// Make a mess, then shake the phone to clean it up.
// On a computer there is a shake button at the bottom.
while (true) {
  color(hue(rnd(360), 100, 55, 0.8))
  circle(rnd(W), rnd(H), 10 + rnd(60))

  if (shaken()) {
    vibrate(200)
    noise(250, 0.3)
    cls("white")
    wait(90)
    cls()
    wait(400)
  }
  wait(30)
}

// DARE: the harder the shake, the louder the noise. accel knows how hard.
// DARE: make it say "OUCH" every time.
