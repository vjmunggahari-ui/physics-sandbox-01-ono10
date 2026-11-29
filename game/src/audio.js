// audio.js — synthesized WebAudio sounds for SKYFORGE. No audio files.
// Every sound is built from oscillators + filtered noise at call time.
// Impact sounds scale with the collision: louder + lower for heavier hits.
let ctx = null;
let muted = false;
function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function ensureAudio() { ac(); }
export function setMuted(m) { muted = m; }
function noiseBuffer(c, dur) {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}
// Generic thud: low sine drop + noise burst. strength 0..1.
export function thud(strength) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const s = Math.min(1, Math.max(0.05, strength));
  const t = c.currentTime;
  const osc = c.createOscillator(), g = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(160 - 70 * s, t);
  osc.frequency.exponentialRampToValueAtTime(45, t + 0.14);
  g.gain.setValueAtTime(0.35 * s, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  osc.connect(g).connect(c.destination);
  osc.start(t); osc.stop(t + 0.18);
  const src = c.createBufferSource(); src.buffer = noiseBuffer(c, 0.08);
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400 + 600 * s;
  const g2 = c.createGain(); g2.gain.setValueAtTime(0.18 * s, t);
  g2.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  src.connect(f).connect(g2).connect(c.destination);
  src.start(t); src.stop(t + 0.1);
}
// Wood creak: short detuned sawtooth wobble.
export function creak() {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator(), g = c.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(190, t);
  osc.frequency.linearRampToValueAtTime(120, t + 0.16);
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 6;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.09, t + 0.04);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  osc.connect(f).connect(g).connect(c.destination);
  osc.start(t); osc.stop(t + 0.2);
}
// Beam snap: sharp noise crack.
export function snap() {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const src = c.createBufferSource(); src.buffer = noiseBuffer(c, 0.12);
  const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 900;
  const g = c.createGain(); g.gain.setValueAtTime(0.4, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t); src.stop(t + 0.13);
}
// Explosion boom: deep sine + long low noise.
export function boom() {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator(), g = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(110, t);
  osc.frequency.exponentialRampToValueAtTime(30, t + 0.5);
  g.gain.setValueAtTime(0.6, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
  osc.connect(g).connect(c.destination);
  osc.start(t); osc.stop(t + 0.6);
  const src = c.createBufferSource(); src.buffer = noiseBuffer(c, 0.4);
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
  const g2 = c.createGain(); g2.gain.setValueAtTime(0.35, t);
  g2.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  src.connect(f).connect(g2).connect(c.destination);
  src.start(t); src.stop(t + 0.42);
}
// Win chime: rising arpeggio.
export function winChime() {
  if (muted) return;
  const c = ac(); if (!c) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    const t = c.currentTime + i * 0.11;
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = 'triangle'; osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    osc.connect(g).connect(c.destination);
    osc.start(t); osc.stop(t + 0.42);
  });
}
// Fail tone: two low descending notes.
export function failTone() {
  if (muted) return;
  const c = ac(); if (!c) return;
  [220, 164.8].forEach((freq, i) => {
    const t = c.currentTime + i * 0.22;
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = 'triangle'; osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(g).connect(c.destination);
    osc.start(t); osc.stop(t + 0.32);
  });
}
// Thruster puff: short filtered noise whoosh.
export function puff() {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const src = c.createBufferSource(); src.buffer = noiseBuffer(c, 0.18);
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1200; f.Q.value = 0.8;
  const g = c.createGain(); g.gain.setValueAtTime(0.1, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t); src.stop(t + 0.2);
}
