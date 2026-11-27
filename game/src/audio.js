// Synthesised sound only: no audio files, nothing fetched. An engine hum whose pitch
// follows the throttle, wind that rises with speed, and short blips for rings, stars,
// fuel, landings and crashes. The context is created on the first user gesture, so a
// screenshot run that never clicks stays silent.

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let windSource = null;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 58;
      const engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      // Looping filtered noise for the wind.
      const length = context.sampleRate * 2;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
      windSource = context.createBufferSource();
      windSource.buffer = buffer;
      windSource.loop = true;
      const windFilter = context.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 700;
      windGain = context.createGain();
      windGain.gain.value = 0;
      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(context.destination);
      windSource.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  function blip(frequency, when, duration, volume) {
    if (context === null) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0, context.currentTime + when);
    gain.gain.linearRampToValueAtTime(volume, context.currentTime + when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + when + duration);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(context.currentTime + when);
    osc.stop(context.currentTime + when + duration + 0.05);
  }

  function thud() {
    if (context === null) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, context.currentTime);
    osc.frequency.exponentialRampToValueAtTime(38, context.currentTime + 0.35);
    gain.gain.setValueAtTime(0.5, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.4);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start();
    osc.stop(context.currentTime + 0.45);
  }

  return {
    ensure,
    /** Keep the hum and the wind in step with the plane; call every frame while flying. */
    setEngine(speed, throttle, boosting) {
      if (context === null) return;
      const now = context.currentTime;
      const target = 0.035 + throttle * 0.02 + (boosting ? 0.025 : 0);
      engineGain.gain.setTargetAtTime(target, now, 0.1);
      engineOsc.frequency.setTargetAtTime(52 + speed * 0.14, now, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.06, speed * 0.00012), now, 0.15);
    },
    quiet() {
      if (context === null) return;
      engineGain.gain.setTargetAtTime(0, context.currentTime, 0.1);
      windGain.gain.setTargetAtTime(0, context.currentTime, 0.1);
    },
    ring() {
      blip(880, 0, 0.18, 0.22);
      blip(1318, 0.09, 0.26, 0.2);
    },
    star() {
      blip(1318, 0, 0.12, 0.16);
    },
    fuel() {
      blip(660, 0, 0.14, 0.18);
      blip(990, 0.08, 0.18, 0.16);
    },
    hit() {
      thud();
    },
    land() {
      blip(523, 0, 0.2, 0.2);
      blip(659, 0.12, 0.2, 0.2);
      blip(784, 0.24, 0.34, 0.22);
    },
    mission() {
      blip(523, 0, 0.18, 0.18);
      blip(659, 0.1, 0.18, 0.18);
      blip(784, 0.2, 0.18, 0.18);
      blip(1046, 0.3, 0.4, 0.2);
    },
    over() {
      blip(392, 0, 0.3, 0.2);
      blip(311, 0.22, 0.3, 0.2);
      blip(233, 0.44, 0.5, 0.2);
    },
  };
}
