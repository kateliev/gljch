cls()
size(64)
const words = ["ONE", "TWO", "THREE", "FOUR"]
let beat = 0
while (true) {
  cls()
  print(words[beat % 4])
  beat = beat + 1
  wait(400)
}
