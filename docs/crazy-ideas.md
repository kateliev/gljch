# gljch Crazy Ideas Drawer: weird physical mischief for rainy days

**Not a roadmap — a shelf of physical sensor hacks to pull down whenever we feel bored and want to turn ordinary phones into strange instruments.**

None of these use a server, Wi-Fi, Bluetooth, or accounts. Every one of them exploits real physics between sensors that browsers already expose in `gljch` (or tiny extensions to `app/engine/sensors/`).

---

## 1. Seismic Telegraph: Table-Tap & Back-to-Back Vibration (`vibrate()` → `accel`)

### The physics
When an Android phone fires its haptic motor (`vibrate([40, 40, 90, ...])`), it shakes at ~130–200 Hz. Lay two phones touching each other on a hard wooden school desk — or hold them pressed back-to-back — and the mechanical shockwave travels straight through the wood or plastic into the *other* phone's accelerometer (`accel.z`).

### Quirks & charm
- **iPhones can listen, even though they cannot buzz:** iOS Safari blocks `navigator.vibrate()`, so an iPhone cannot *transmit* motor pulses — **but** its `devicemotion` accelerometer feels an Android phone buzzing next to it on a table!
- **Knuckle compatibility (a feature, not a bug):** A kid rapping their knuckles on the desk in Morse rhythm (`knock — knock — knock-knock`) produces the exact same `accel.z` spikes. Two phones sitting on opposite ends of a desk both feel the knocks at the same instant!

### How it could work
- Sample `devicemotion` at its full hardware rate (~60–100 Hz in `app/engine/sensors/body.js`) before smoothing.
- High-pass filter `accel.z` (when `gravity.z > 0.85`, i.e., phone lying flat on a table) to strip out slow table wobble and isolate sharp impacts / buzz envelopes (`30–120 ms` bursts).
- Decode short OOK / pulse-width patterns (3–5 bits per second when pressed together, or rhythmic tap patterns like *shave-and-a-haircut* across a wooden table).
- **Self-blanking:** mute seismic listening while our own `vibrate()` pattern is running.

### Toy ideas
- **Secret Desk Knock:** Unlock a hidden screen or trigger a synchronized bass drop across every phone lying on the same table when someone knocks a secret rhythm.
- **Domino Chain:** Line 5 phones up touching edge-to-edge on a desk; Phone 1 animates a ball hitting its right edge and fires `vibrate([60, 40, 120])`, which wakes Phone 2, and so on down the table.

---

## 2. Magnetic Compass Handshake (`heading` / Magnetometer Warp)

### The physics
Every modern smartphone is packed with permanent magnets: speaker voice-coil magnets, camera OIS magnets, and (on iPhones and newer Androids) an entire ring of **MagSafe / Qi2 neodymium magnets** in the back.

Meanwhile, `deviceorientation` (`heading` in `gljch`) reads the phone's 3-axis Hall-effect magnetometer, which normally measures Earth's tiny ~25–65 µT magnetic field. Slide another phone within **2–6 cm** and the local magnetic field warps wildly — swinging `heading` by **30°–180° in a fraction of a second while the gyroscope/accelerometer (`gravity`, `accel`) knows the phone itself did NOT actually rotate!**

### The clever sensor-fusion trick ("Magnet vs. Turning")
Normally `heading` changes when *you* turn your phone. How do we tell "I turned my phone" apart from "another phone (or magnet) just touched mine"?
- Compare **`Δheading` per frame** against **`rotationRate.alpha`** from `DeviceMotionEvent`!
- If `|Δheading| > 25°` over 200 ms **while** `|rotationRate| < 10°/s` and `gravity` is steady → **something magnetic just came close to the phone!**

### Toy ideas
- **Touch Phones to Fuse / Trade:** Two kids bring their phones cheek-to-cheek; both detect the magnetic anomaly spike simultaneously (and can optionally fire a `ghost` ultrasonic chirp at that exact moment so *only* two phones physically touching trade creatures or mix paint colours!).
- **Fridge Magnet / Magic Wand:** Wave any kitchen magnet (or wired earbud case!) in circles around the phone without touching the screen to bend visuals, warp pitch, or reveal invisible ink.
- **Metal / Stud Finder:** Watch subtle compass deflection while sweeping the phone inches above hidden screws or wires.

---

## 3. Thunder & Lightning: Physical Distance Ruler (`blink` + `chirp`)

### The physics
Light crosses a room instantaneously (`300,000,000 m/s`). Sound crawls at **`343 m/s`** (~`2.9 milliseconds per metre`).

If Phone A fires a **light flash** (`torch` or bright screen flash) **and** a crisp **acoustic chirp** at the exact same millisecond:
1. Phone B's camera / screen sensor sees the flash at $t_{\text{light}}$.
2. Phone B's microphone hears the acoustic pulse at $t_{\text{sound}}$.
3. After subtracting a one-time fixed camera-pipeline offset (~45 ms), $(t_{\text{sound}} - t_{\text{light}}) \times 343\text{ m/s}$ tells the program **roughly how many metres apart the two phones are**!

### Toy ideas
- **Elastic Rubber Band Between Two Phones:** Pull your phone physically 3 metres away from your friend's phone and the pitch stretches higher and tighter; walk closer and it slackens!
- **Proximity Hot/Cold Radar:** Screen pulses faster and redder as two kids walk toward each other across a gym.

---

## 4. Ultrasonic Doppler Hand-Radar (Zero-Camera Theremin)

### The physics
One phone talks to *itself*: its speaker plays a quiet, continuous single pure sine wave at **`18,800 Hz`** (inaudible), while its own microphone watches the narrow FFT bins immediately below and above `18,800 Hz` (`18,650 .. 18,950 Hz`).

When you wave your hand *toward* the phone at `1.5 m/s`, the reflected sound wave compresses upward by:
$$\Delta f \approx 2 f_0 \frac{v}{c} \approx 2 \times 18800 \times \frac{1.5}{343} \approx +165\text{ Hz}$$
Pull your hand *away* and energy shifts down to `−165 Hz`!

### Why it's wild
- Works in **pitch darkness** where the camera sees pure black.
- Needs **zero camera permission** (mic only).
- Turns a phone lying on a desk into an invisible **Jedi Force / Theremin** controller: push air toward the bottom of the phone to shove particles away or bend synth pitch!

---

## 5. Firefly Swarm: Kuramoto Coupled Oscillators

### The physics
In Southeast Asia, thousands of fireflies in a tree start blinking randomly and within a minute end up flashing in eerie, dead-perfect unison — with no leader and no network protocol. Each firefly simply runs a 1-second phase clock `0..1`, and whenever it hears/sees a neighbour flash (`beat()`, `chirp.hear()`, or `blink.see()`), it nudges its own clock slightly forward!

### Toy ideas
- **15 Phones in a Dark Classroom:** Every kid runs the exact same 15-line program. Scatter the phones around the desks. At first, random chaos of beeps and coloured flashes — within 20 seconds, the entire room self-organises into a single breathing, pulsing light-and-sound organism. Clap your hands to scramble them and watch them re-lock!

---

## 6. "Bump" Handshake (`shaken()` + `"ghost"` Chirp)

### The physics
Remember the early-iPhone *Bump* app, which needed GPS + a cloud server to match timestamps? We don't need a server at all!
- When two kids gently **clink their phones together**, *both* phones feel a sharp horizontal `accel` impact within the same `50 ms` window.
- Any phone that feels a bump listens for `300 ms` (and whichever phone is "holding the ball" fires an immediate `"ghost"` chirp `50 ms` after feeling a bump).
- A bystander 2 metres away might hear the ultrasonic chirp, **but** their phone wasn't bumped in that `300 ms` window, so their phone ignores it! Physical contact becomes the security key.
