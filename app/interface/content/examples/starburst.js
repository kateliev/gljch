cls()
thick(2)
for (let i = 0; i < 360; i += 3) {
  const a = i * Math.PI / 180
  color(i)
  line(W / 2, H / 2, W / 2 + Math.cos(a) * W, H / 2 + Math.sin(a) * H)
  sound(200 + i * 3, 30)
  wait(20)
}

// DARE: play it backwards, from high to low.
// DARE: never stop: new stars, in random places.
