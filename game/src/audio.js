// Procedural WebAudio sounds, made on the first interaction so the page
// needs no audio files and makes no network request.
let context = null;
let muted = false;
let stepFlip = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return context;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  return context;
}

function tone(freq, seconds, type = 'sine', gain = 0.08, delay = 0, slideTo = null) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

export function playEvent(event) {
  if (event === 'step') {
    stepFlip = !stepFlip;
    tone(stepFlip ? 210 : 185, 0.07, 'triangle', 0.025);
  } else if (event === 'bump') {
    tone(95, 0.12, 'sine', 0.07, 0, 70);
  } else if (event === 'locked') {
    tone(160, 0.14, 'square', 0.035);
    tone(140, 0.18, 'square', 0.035, 0.13);
  } else if (event === 'key') {
    tone(880, 0.16, 'sine', 0.07);
    tone(1174, 0.2, 'sine', 0.07, 0.1);
    tone(1568, 0.3, 'sine', 0.06, 0.2);
  } else if (event === 'win') {
    [523, 659, 784, 1046].forEach((freq, i) => tone(freq, 0.34, 'triangle', 0.08, i * 0.13));
    tone(1318, 0.55, 'sine', 0.06, 0.55);
  }
}
