// Tap anywhere (or press Enter) to chirp a short message across the room.
// Anyone else running this hears it through the microphone.
size(20)
const log = ["tap or press enter to talk"]

while (true) {
  if (tapped() || key() === "Enter") {
    const msg = input("say:")
    if (msg) {
      chirp.send(msg)
      log.push("> " + msg)
    }
  }

  const heard = chirp.hear()
  if (heard !== null) log.push("< " + heard)

  const lines = Math.max(4, Math.floor((H - 220) / 32))
  while (log.length > lines) log.shift()

  cls()
  for (let i = 0; i < log.length; i++) {
    color(log[i][0] === "<" ? "#d4ff3f" : log[i][0] === ">" ? "#ff2bd6" : "#888")
    text(log[i], 20, 96 + i * 32)
  }
  frame()
}

// DARE: add chirp.mode("ghost") at the top to send secret messages nobody can hear.
// DARE: flash the screen with cls(rnd(360)) whenever a new message arrives.
