cls()
const colours = ["red", "lime", "blue"]
let i = 0
while (true) {
  cls(colours[i % 3])
  i = i + 1
  wait(200)
}
