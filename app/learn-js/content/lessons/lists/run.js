cls()
const colours = ["red", "orange", "yellow", "lime", "cyan", "violet"]
for (let i = 0; i < colours.length; i++) {
  color(colours[i])
  rect(50 + i * 80, 200, 70, 70)
}
