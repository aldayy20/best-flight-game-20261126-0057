// Synthesised sound: no audio files, no network. A WebAudio engine hum
// that follows the throttle, wind noise that follows the speed, and small
// beeps for rings, landings and alarms. Everything starts on the first
// player gesture, because browsers will not play before one.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineSub = null;
  let engineGain = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;
  let started = false;

  function start() {
    if (started) return;
    started = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      // Engine: a sawtooth plus a sub octave, through a low-pass.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineSub = ctx.createOscillator();
      engineSub.type = 'square';
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineSub.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineSub.start();
      // Wind: looped noise through a band-pass.
      const size = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < size; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 700;
      windFilter.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      noise.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ctx.destination);
      noise.start();
    } catch {
      ctx = null; // Sound is a garnish: silence never stops the game.
    }
  }

  // Called every frame with the flight state; the hum and the wind follow.
  function update(throttle, speed, onGround) {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const rpm = 42 + throttle * 78;
    engineOsc.frequency.setTargetAtTime(rpm, now, 0.08);
    engineSub.frequency.setTargetAtTime(rpm / 2, now, 0.08);
    const target = onGround ? 0.015 + throttle * 0.03 : 0.02 + throttle * 0.075;
    engineGain.gain.setTargetAtTime(target, now, 0.12);
    windGain.gain.setTargetAtTime(Math.min(0.12, speed * 0.0011), now, 0.2);
    windFilter.frequency.setTargetAtTime(400 + speed * 9, now, 0.2);
  }

  function beep(freq, seconds, type, volume) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume || 0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds + 0.02);
  }

  function ring() {
    beep(880, 0.16, 'sine', 0.16);
    setTimeout(() => beep(1318, 0.22, 'sine', 0.14), 90);
  }
  function touchdown() {
    beep(180, 0.18, 'triangle', 0.2);
  }
  function alarm() {
    beep(520, 0.12, 'square', 0.06);
  }
  function crash() {
    beep(90, 0.5, 'sawtooth', 0.2);
  }

  function toggleMute() {
    muted = !muted;
    if (ctx) {
      if (muted) {
        engineGain.gain.value = 0;
        windGain.gain.value = 0;
      }
    }
    return muted;
  }

  return { start, update, ring, touchdown, alarm, crash, toggleMute };
}
