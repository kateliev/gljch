// Makes files of what is on the screen: a picture, or a clip with sound. It only
// makes them. What happens to them is for whoever is told with onFile().

const MAX_SECONDS = 60;
const FRAMES = 30; // a second
const BITS = 6_000_000; // a second

// iPhones cannot keep WebM among their photos, even where they can record it.
const TYPES = /^Apple/.test(navigator.vendor)
  ? ['video/mp4', 'video/webm']
  : ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];

// getMic(): the microphone's track, if it is on
// onFile({ blob, kind: 'picture' or 'clip', extension })
// onRecording(seconds left), and null when it is over
export function createRecorder({ canvas, screen, sound, getMic, onFile, onRecording, onProblem }) {
  let isSnapping = false;
  let recorder = null;
  let timer = 0;

  async function snap() {
    if (isSnapping) return; // a program can ask all the time
    isSnapping = true;
    try {
      const { image } = await screen.snapshot();
      const paper = new OffscreenCanvas(image.width, image.height);
      paper.getContext('2d').drawImage(image, 0, 0);
      image.close();
      onFile({ blob: await paper.convertToBlob({ type: 'image/png' }), kind: 'picture', extension: 'png' });
    } catch (error) {
      onProblem(error);
    } finally {
      isSnapping = false;
    }
  }

  function record(seconds) {
    if (recorder) return;
    const length = Math.min(MAX_SECONDS, Math.max(1, Number(seconds) || 5));
    let hearing = null;
    try {
      const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      const stream = canvas.captureStream(FRAMES);
      hearing = sound.listen(getMic());
      if (hearing) stream.addTrack(hearing.track);
      const pieces = [];
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: BITS });
      recorder.ondataavailable = ({ data }) => pieces.push(data);
      recorder.onstop = () => {
        hearing?.stop();
        for (const track of stream.getTracks()) track.stop();
        recorder = null;
        onRecording(null);
        const blob = new Blob(pieces, { type: mimeType.split(';')[0] });
        if (blob.size) onFile({ blob, kind: 'clip', extension: blob.type.split('/')[1] });
      };
      recorder.start();
      count(Math.round(length));
    } catch (error) {
      recorder = null;
      hearing?.stop();
      onProblem(error);
    }
  }

  function count(left) {
    if (!left) return stop();
    onRecording(left);
    timer = setTimeout(count, 1000, left - 1);
  }

  // What there is so far is still a clip.
  function stop() {
    clearTimeout(timer);
    if (recorder?.state === 'recording') recorder.stop();
  }

  return { snap, record, stop };
}
