const MAX_VOICES = 12;
const MAX_VOLUME = 0.6;
const WAVES = ['square', 'sine', 'sawtooth', 'triangle'];

export function createSound() {
  let audio = null;
  let output = null; // everything that can be heard goes through here
  const voices = new Set();

  // Browsers only allow sound after the user has pressed something.
  function wake() {
    try {
      if (!audio) {
        audio = new AudioContext();
        output = audio.createGain();
        output.connect(audio.destination);
      }
      if (audio.state === 'suspended') audio.resume();
    } catch { /* no sound on this machine */ }
    return audio;
  }

  function play({ freq, ms, wave, vol }) {
    if (!audio || voices.size >= MAX_VOICES) return;
    const start = audio.currentTime;
    const length = Math.max(0.01, (Number(ms) || 0) / 1000);

    const gain = audio.createGain();
    gain.gain.setValueAtTime(Math.min(MAX_VOLUME, Math.max(0.0001, Number(vol) || 0)), start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);

    const voice = wave === 'noise' ? noise() : tone(freq, wave);
    voice.connect(gain).connect(output);
    voice.onended = () => voices.delete(voice);
    voices.add(voice);
    voice.start(start);
    voice.stop(start + length + 0.02);
  }

  function tone(freq, wave) {
    const oscillator = audio.createOscillator();
    oscillator.type = WAVES.includes(wave) ? wave : 'square';
    oscillator.frequency.value = Number(freq) || 0;
    return oscillator;
  }

  let hiss = null;
  function noise() {
    if (!hiss) {
      hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const samples = hiss.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const source = audio.createBufferSource();
    source.buffer = hiss;
    source.loop = true;
    return source;
  }

  function silence() {
    for (const voice of voices) voice.stop();
  }

  // What can be heard as a track to record, together with the microphone if
  // there is one. The microphone does not come out of the speakers.
  function listen(mic) {
    if (!audio) return null;
    const ear = audio.createMediaStreamDestination();
    output.connect(ear);
    const voice = mic && audio.createMediaStreamSource(new MediaStream([mic]));
    voice?.connect(ear);
    return {
      track: ear.stream.getAudioTracks()[0],
      stop() {
        output.disconnect(ear);
        voice?.disconnect();
      },
    };
  }

  return { wake, play, silence, listen, get output() { return output; } };
}
