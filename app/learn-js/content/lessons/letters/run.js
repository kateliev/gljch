cls()
const word = "RANSOM"
for (let i = 0; i < word.length; i++) {
  color(rnd(360))
  size(40 + rnd(60))
  text(word[i], 40 + i * 80, 200 + rnd(60))
}
