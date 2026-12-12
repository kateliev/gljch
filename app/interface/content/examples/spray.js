function spray(x, y, r) {
  for (let i = 0; i < 40; i++) {
    const a = rnd() * Math.PI * 2
    const d = rnd() * r
    plot(x + Math.cos(a) * d, y + Math.sin(a) * d, 3)
  }
}

let x = 0, y = H / 2
color("hotpink")
while (true) {
  spray(x, y, 18)
  x += 4
  y += Math.sin(x / 40) * 6
  if (x > W) { x = 0; y = rnd(H); color(rnd(360)) }
  frame()
}

// DARE: make the can drip.
// DARE: spray the first letter of your name.
