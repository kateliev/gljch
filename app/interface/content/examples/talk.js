// Type a short message and press Enter to chirp it across the room.
// Anyone else running this hears it through the microphone.
size(24)
const log = ["type a message and press enter"]
let draft = ""

while (true) {
  const k = key()
  if (k === "Enter") {
    const msg = draft || "hello!"
    chirp.send(msg)
    log.push("> " + msg)
    draft = ""
  } else if (k === "Backspace") {
    draft = draft.slice(0, -1)
  } else if (k.length === 1 && draft.length < 24) {
    draft += k
  }

  const heard = chirp.hear()
  if (heard !== null) log.push("< " + heard)
  if (log.length > 14) log.shift()

  cls()
  for (let i = 0; i < log.length; i++) {
    color(log[i][0] === "<" ? "#d4ff3f" : log[i][0] === ">" ? "#ff2bd6" : "#888")
    text(log[i], 24, 48 + i * 36)
  }
  color("white")
  text("> " + draft + (Math.floor(time() * 2) % 2 ? "_" : ""), 24, H - 40)
  frame()
}

// DARE: add chirp.mode("ghost") at the top to send secret messages nobody can hear.
// DARE: flash the screen with cls(rnd(360)) whenever a new message arrives.
