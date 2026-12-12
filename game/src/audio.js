// Offline synthesised sound: drips, paper, brass and a low tide bell.
// No audio files, no network — a few oscillators and a noise buffer.

let ctx = null;
let muted = false;

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function tone(freq, seconds, type = "sine", gain = 0.08, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
}

export const sound = {
  step() { tone(180 + Math.random() * 60, 0.07, "triangle", 0.025, 120); },
  bump() { tone(90, 0.12, "sine", 0.07, 60); },
  key() { [880, 1174.7, 1568].forEach((f, i) => tone(f, 0.35, "sine", 0.07, null, i * 0.07)); },
  ink() { tone(520, 0.25, "sine", 0.06, 780); },
  valve() { tone(140, 0.7, "sawtooth", 0.035, 70); tone(392, 0.5, "sine", 0.05, null, 0.15); },
  pulse() { tone(659.3, 0.6, "sine", 0.07, 1318.5); },
  hurt() { tone(220, 0.3, "square", 0.05, 110); },
  chalk() { tone(1400, 0.08, "triangle", 0.04, 900); },
  gate() { [196, 293.7, 392].forEach((f, i) => tone(f, 0.8, "triangle", 0.08, null, i * 0.1)); },
  fanfare() {
    [392, 523.3, 659.3, 784, 1046.5].forEach((f, i) => tone(f, 0.7, "triangle", 0.09, null, i * 0.13));
    tone(98, 1.6, "sine", 0.1, null, 0.1);
  },
  drowned() { [330, 262, 196, 131].forEach((f, i) => tone(f, 0.9, "sine", 0.08, f * 0.94, i * 0.22)); },
};
