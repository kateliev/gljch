// One sensor that has to be asked for: the camera, the microphone or the motion
// sensors. It is on only while a program that needs it is running.
//
// open(onLost) may take as long as somebody thinks about the browser's question,
// and the program may be over by then: after a close(), an open() that is still
// under way has to leave everything off. It calls onLost() if the sensor goes away.

// States: off, asking, on, denied (somebody said no), missing (there is none).
export function createSwitch({ open, close, onChange }) {
  let state = 'off';
  let isMuted = false; // switched off by hand
  let opening = null;
  let lastAsk = 0;

  function become(next) {
    state = next;
    onChange({ state, isMuted });
  }

  async function ask() {
    const id = ++lastAsk;
    become('asking');
    let answer = 'on';
    try {
      await open(lose);
    } catch (error) {
      answer = error.name === 'NotAllowedError' || error.name === 'SecurityError' ? 'denied' : 'missing';
    }
    // Stopped in the meantime. A no still counts.
    if (id === lastAsk || (answer === 'denied' && state === 'off')) become(answer);
  }

  function lose() {
    if (state !== 'on') return;
    close();
    become('missing');
  }

  // Resolves when there is an answer. After a no, it does not ask again by
  // itself: only if somebody presses the button.
  function start({ askAgain = false } = {}) {
    if (isMuted || (state === 'denied' && !askAgain)) return null;
    if (state === 'on') return null;
    if (state !== 'asking') opening = ask();
    return opening;
  }

  function stop() {
    if (state !== 'on' && state !== 'asking') return;
    lastAsk++;
    close();
    become('off');
  }

  function mute(muted) {
    isMuted = muted;
    if (muted) stop();
    onChange({ state, isMuted });
  }

  return { start, stop, mute, get state() { return state; }, get isMuted() { return isMuted; } };
}
