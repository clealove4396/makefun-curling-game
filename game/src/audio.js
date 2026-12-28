// Synthesised rink audio: granite clicks, sliding rumble, brush swish and
// score chimes. No audio files, no network — everything is WebAudio nodes.

let ctx = null;
let muted = false;
let slideNodes = null;

export function audioInit() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
}

export function toggleMute() {
  muted = !muted;
  if (muted) stopSlide();
  return muted;
}
export const isMuted = () => muted;

function noiseBuffer(seconds) {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function blip(freq, dur, gain, type = 'sine', slideTo = null) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

// Granite on granite: a short bright crack whose pitch falls with impact.
export function clickSound(power) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.09);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 2400 - Math.min(1200, power * 3);
  filter.Q.value = 6;
  const g = ctx.createGain();
  const vol = Math.min(0.5, 0.08 + power / 500);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t);
  blip(1900 - Math.min(700, power * 1.6), 0.07, vol * 0.5, 'triangle');
}

export function releaseSound() { blip(320, 0.16, 0.05, 'sine', 190); }
export function sweepSound() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.18);
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass'; filter.frequency.value = 3200;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.045, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t);
}

export function scoreSound(points) {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  for (let i = 0; i < Math.min(4, Math.max(1, points)); i++) {
    setTimeout(() => blip(notes[i], 0.34, 0.09, 'triangle'), i * 110);
  }
}

export function fanfareSound() {
  [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
    setTimeout(() => blip(f, 0.5, 0.1, 'triangle'), i * 140));
}

// Continuous low rumble while a stone slides; gain follows its speed.
export function setSlideLevel(level) {
  if (!ctx || muted) return;
  if (level <= 0.01) { stopSlide(); return; }
  if (!slideNodes) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(1.2);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(filter).connect(g).connect(ctx.destination);
    src.start();
    slideNodes = { src, g };
  }
  slideNodes.g.gain.setTargetAtTime(Math.min(0.12, level), ctx.currentTime, 0.08);
}

export function stopSlide() {
  if (!slideNodes || !ctx) return;
  const { src, g } = slideNodes;
  slideNodes = null;
  g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  setTimeout(() => { try { src.stop(); } catch { /* already stopped */ } }, 250);
}
