const MAX_VOICES = 12;
const MAX_VOLUME = 0.6;
const IDLE_SUSPEND_MS = 500;
const WAVES = ['square', 'sine', 'sawtooth', 'triangle'];

export function createSound() {
  let audio = null;
  let output = null; // everything that can be heard goes through here
  let isHeld = false;
  let listeners = 0;
  let sleepTimer = 0;
  const voices = new Set();

  function cancelSleep() {
    if (!sleepTimer) return;
    clearTimeout(sleepTimer);
    sleepTimer = 0;
  }

  function scheduleSleep() {
    cancelSleep();
    if (!audio || isHeld || voices.size > 0 || listeners > 0) return;
    sleepTimer = setTimeout(() => {
      sleepTimer = 0;
      if (audio && !isHeld && !voices.size && !listeners && audio.state === 'running') {
        audio.suspend().catch(() => {});
      }
    }, IDLE_SUSPEND_MS);
  }

  // Browsers only allow sound after the user has pressed something.
  function wake() {
    cancelSleep();
    try {
      if (!audio) {
        audio = new AudioContext();
        output = audio.createGain();
        output.connect(audio.destination);
      }
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    } catch { /* no sound on this machine */ }
    return audio;
  }

  function hold(active) {
    isHeld = active;
    if (active) {
      cancelSleep();
      if (audio?.state === 'suspended') audio.resume().catch(() => {});
    } else {
      scheduleSleep();
    }
  }

  function play({ freq, ms, wave, vol }) {
    if (!audio || voices.size >= MAX_VOICES) return;
    cancelSleep();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const start = audio.currentTime;
    const length = Math.max(0.01, (Number(ms) || 0) / 1000);

    const gain = audio.createGain();
    gain.gain.setValueAtTime(Math.min(MAX_VOLUME, Math.max(0.0001, Number(vol) || 0)), start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);

    const voice = wave === 'noise' ? noise() : tone(freq, wave);
    voice.connect(gain).connect(output);
    voice.onended = () => {
      voices.delete(voice);
      voice.disconnect();
      gain.disconnect();
      scheduleSleep();
    };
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
    for (const voice of voices) {
      try { voice.stop(); } catch { /* already stopped */ }
    }
  }

  // What can be heard as a track to record, together with the microphone if
  // there is one. The microphone does not come out of the speakers.
  function listen(mic) {
    if (!audio) return null;
    cancelSleep();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    listeners++;
    let isStopped = false;
    const ear = audio.createMediaStreamDestination();
    output.connect(ear);
    const voice = mic && audio.createMediaStreamSource(new MediaStream([mic]));
    voice?.connect(ear);
    return {
      track: ear.stream.getAudioTracks()[0],
      stop() {
        if (isStopped) return;
        isStopped = true;
        listeners--;
        output.disconnect(ear);
        voice?.disconnect();
        scheduleSleep();
      },
    };
  }

  return { wake, hold, play, silence, listen, get output() { return output; } };
}
