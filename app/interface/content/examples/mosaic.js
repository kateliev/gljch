// The camera, as big coloured squares. Say yes when the browser asks.
const s = 24

while (true) {
  const pixels = camPixels() // red, green, blue, alpha, red, green, blue, alpha...
  for (let y = 0; y < H; y += s)
    for (let x = 0; x < W; x += s) {
      const row = Math.floor(y / H * camH)
      const column = Math.floor(x / W * camW)
      const i = (row * camW + column) * 4
      color(`rgb(${pixels[i]}, ${pixels[i + 1]}, ${pixels[i + 2]})`)
      rect(x, y, s - 2, s - 2)
    }
  frame()
}

// DARE: circles instead of squares, and the brighter, the bigger.
// DARE: swap red and blue. Who looks best as a Martian?
