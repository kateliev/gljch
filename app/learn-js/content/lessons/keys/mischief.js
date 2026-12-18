cls()
size(32)
print("Space shakes, c paints")
while (true) {
  if (key() === " ") {
    editor.shake(300)
  }
  if (key() === "c") {
    ui.color(rnd(360))
  }
  frame()
}
