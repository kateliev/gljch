cls()
color("#ff3b3b")
size(32)
print("FORMATTING DRIVE C: ...")
for (let p = 0; p <= 100; p += 9) {
  print(p + "% complete")
  noise(60)
  wait(250)
}
beep()
editor.crash("Kernel panic: not syncing.",
             "Press ESC to continue.")

// DARE: write a crash message of your own.
// DARE: let something strange happen at 54%.
