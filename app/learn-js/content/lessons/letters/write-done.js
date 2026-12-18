cls()
size(48)
const word = input("A word?")
let back = ""
for (let i = 0; i < word.length; i++) {
  back = word[i] + back
}
print(back)
