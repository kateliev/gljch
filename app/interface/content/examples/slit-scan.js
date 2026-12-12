// One thin slice of the camera at a time. Move, and you get smeared over time.
const s = 3
let x = 0

while (true) {
  // From the middle of the picture, 1 wide, to here on the screen, s wide
  ctx.drawImage(cam(), camW / 2, 0, 1, camH, x, 0, s, H)
  x += s
  if (x > W) x = 0
  wait(30)
}

// DARE: can you give yourself two heads?
// DARE: scan downwards instead. Then nod.
