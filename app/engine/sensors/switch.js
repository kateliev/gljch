// One sensor that has to be asked for: the camera, the microphone or the motion
// sensors. It is on only while a program that needs it is running.
//
// open(onLost) may take as long as somebody thinks about the browser's question,
// and the program may be over by then. It calls onLost() if the sensor goes away.

// States: off, asking, on, denied (somebody said no), missing (there is none).
export function createSwitch({ open, close, onChange }) {
  let state = 'off';
  let isWanted = false;
  let isMuted = false; // switched off by hand
  let opening = null;

  function become(next) {
    state = next;
    onChange({ state, isMuted });
  }

  async function ask() {
    become('asking');
    try {
      await open(lose);
      if (isWanted) return become('on');
      close();
      become('off');
    } catch (error) {
      become(error.name === 'NotAllowedError' || error.name === 'SecurityError' ? 'denied' : 'missing');
    } finally {
      opening = null;
    }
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
    isWanted = true;
    if (state === 'on') return null;
    opening ??= ask();
    return opening;
  }

  function stop() {
    isWanted = false;
    if (state !== 'on') return;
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
