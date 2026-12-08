// Tiny WebAudio sound effects, all synthesized: no audio files.
// Whistle, kick thump, goal cheer, post clang, tackle thud, UI click.

let audioCtx = null;
let muted = false;

function ctx() {
  if (audioCtx) return audioCtx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  audioCtx = new AC();
  return audioCtx;
}

export function unlockSound() {
  const ac = ctx();
  if (ac && ac.state === 'suspended') ac.resume();
}

export function setMuted(value) {
  muted = value;
}

function tone(freq, dur, type, gainValue, slideTo) {
  if (muted) return;
  const ac = ctx();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  gain.gain.setValueAtTime(gainValue || 0.12, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

function noiseBurst(dur, gainValue, lowFreq) {
  if (muted) return;
  const ac = ctx();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowFreq || 1200;
  const gain = ac.createGain();
  gain.gain.value = gainValue || 0.15;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  source.start();
}

export function playSound(name) {
  switch (name) {
    case 'kick':
      tone(140, 0.09, 'sine', 0.2, 60);
      noiseBurst(0.05, 0.1, 900);
      break;
    case 'goal':
      tone(523, 0.18, 'triangle', 0.16);
      setTimeout(() => tone(659, 0.18, 'triangle', 0.16), 120);
      setTimeout(() => tone(784, 0.3, 'triangle', 0.18), 240);
      noiseBurst(0.7, 0.12, 2400);
      // Crowd swell: a second roar as the replay starts.
      setTimeout(() => noiseBurst(0.9, 0.1, 1800), 500);
      break;
    case 'whistle':
      tone(2350, 0.22, 'square', 0.05);
      setTimeout(() => tone(2350, 0.3, 'square', 0.05), 260);
      break;
    case 'fulltime':
      // Three long blasts: full time.
      tone(2350, 0.3, 'square', 0.05);
      setTimeout(() => tone(2350, 0.3, 'square', 0.05), 360);
      setTimeout(() => tone(2350, 0.7, 'square', 0.05), 720);
      break;
    case 'save':
      noiseBurst(0.12, 0.16, 700);
      tone(220, 0.12, 'sine', 0.14, 110);
      break;
    case 'cheer':
      // Crowd swell on a shot: a short roar that lifts the moment.
      noiseBurst(0.5, 0.09, 2000);
      break;
    case 'post':
      tone(1180, 0.16, 'square', 0.06, 900);
      break;
    case 'tackle':
      noiseBurst(0.08, 0.14, 500);
      break;
    case 'click':
      tone(880, 0.05, 'sine', 0.08);
      break;
    default:
      break;
  }
}
