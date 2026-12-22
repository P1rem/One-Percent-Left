let context;
export let muted = false;
export const setMuted = (value) => { muted = value; };

function tone(frequency, seconds, volume = 0.05, type = 'sine', delay = 0) {
  if (muted) return;
  try {
    context ||= new AudioContext();
    context.resume();
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain).connect(context.destination);
    osc.start(start);
    osc.stop(start + seconds);
  } catch { /* sound is optional */ }
}

export const sounds = {
  step: () => tone(120, 0.06, 0.05, 'triangle'),
  peek: () => { tone(660, 0.1); tone(990, 0.15, 0.04, 'sine', 0.08); },
  low: () => { tone(440, 0.12, 0.04, 'square'); tone(440, 0.12, 0.04, 'square', 0.18); },
  use: () => tone(520, 0.2),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 0.05, 'sine', i * 0.12)),
  lose: () => [330, 262, 196].forEach((f, i) => tone(f, 0.35, 0.05, 'sawtooth', i * 0.18)),
};
