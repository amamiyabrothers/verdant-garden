// A tiny WebAudio synth: every sound is made from oscillators and filtered noise, so the
// game needs no audio files and works fully offline. Everything is mute-safe: if the
// browser has no audio, or the player never interacts, the calls simply do nothing.

/** Seconds a short blip lasts, and the frequencies each named sound plays. */
const SOUNDS = {
  plant: { type: 'sine', from: 320, to: 180, seconds: 0.12, gain: 0.12 },
  water: { type: 'sine', from: 900, to: 1400, seconds: 0.18, gain: 0.05 },
  harvest: { type: 'triangle', from: 660, to: 990, seconds: 0.22, gain: 0.14 },
  pest: { type: 'sawtooth', from: 140, to: 90, seconds: 0.25, gain: 0.08 },
  season: { type: 'sine', from: 392, to: 523, seconds: 0.5, gain: 0.1 },
  goal: { type: 'triangle', from: 523, to: 784, seconds: 0.4, gain: 0.14 },
  wither: { type: 'sawtooth', from: 220, to: 110, seconds: 0.5, gain: 0.08 },
  click: { type: 'sine', from: 500, to: 500, seconds: 0.05, gain: 0.06 },
};

export function createAudio() {
  let context = null;
  let muted = false;

  /** Create the context on first use (browsers only allow audio after a gesture). */
  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  /** Play one named blip; safe to call before any gesture or with no audio at all. */
  function play(name) {
    if (muted) return;
    const ctx = ensure();
    const spec = SOUNDS[name];
    if (ctx === null || spec === undefined) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const now = ctx.currentTime;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = spec.type;
      oscillator.frequency.setValueAtTime(spec.from, now);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, spec.to), now + spec.seconds);
      gain.gain.setValueAtTime(spec.gain, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + spec.seconds);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(now);
      oscillator.stop(now + spec.seconds + 0.02);
      // A harvest chime rings twice: a bright second note a beat later.
      if (name === 'harvest' || name === 'goal') {
        const second = ctx.createOscillator();
        const secondGain = ctx.createGain();
        second.type = spec.type;
        second.frequency.setValueAtTime(spec.to * 1.5, now + 0.09);
        secondGain.gain.setValueAtTime(spec.gain * 0.8, now + 0.09);
        secondGain.gain.exponentialRampToValueAtTime(0.0001, now + spec.seconds + 0.09);
        second.connect(secondGain).connect(ctx.destination);
        second.start(now + 0.09);
        second.stop(now + spec.seconds + 0.11);
      }
    } catch {
      // A failed blip never breaks the game.
    }
  }

  return {
    play,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
