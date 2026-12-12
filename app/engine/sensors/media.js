// Asks the browser for the camera and the microphone. If both are wanted in the
// same moment, that is one question, not two.

let wanted = null;
let answer = null;

// kind: 'video' or 'audio'. Gives a track; fails like getUserMedia() does.
export function askFor(kind, constraints) {
  wanted = { ...wanted, [kind]: constraints };
  answer ??= Promise.resolve().then(() => {
    const all = wanted;
    wanted = answer = null;
    return ask(all);
  });
  return answer.then((tracks) => tracks[kind]());
}

async function ask(constraints) {
  const { mediaDevices } = navigator;
  const kinds = Object.keys(constraints);
  if (!mediaDevices) throw new DOMException('needs https', 'NotFoundError');
  const get = async (what) => {
    const stream = await mediaDevices.getUserMedia(what);
    return Object.fromEntries(stream.getTracks().map((track) => [track.kind, () => track]));
  };
  if (kinds.length === 1) return get(constraints);
  try {
    return await get(constraints);
  } catch { // one of them is not there, or not allowed: find out which
    const tracks = {};
    for (const kind of kinds) {
      try {
        Object.assign(tracks, await get({ [kind]: constraints[kind] }));
      } catch (error) {
        tracks[kind] = () => { throw error; };
      }
    }
    return tracks;
  }
}
