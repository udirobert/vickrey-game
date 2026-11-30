// VICKREY — synthesized soundscape. No assets: every sound is WebAudio
// oscillators and filtered noise, so the single-file build stays small.
// Candlelit room ambience, wax, paper, coins, the crack of a broken seal.

let ctx = null;
let master = null;
let ambientOn = false;
let muted = false;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function noiseBuffer(seconds = 1) {
  const c = ac();
  const buf = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

// brown-ish noise: integrate white noise, normalize
function brownBuffer(seconds = 2) {
  const c = ac();
  const buf = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0, peak = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.02 * w) / 1.02;
    d[i] = last * 3.5;
    if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]);
  }
  const g = peak > 0 ? 0.9 / peak : 1;
  for (let i = 0; i < d.length; i++) d[i] *= g;
  return buf;
}

function env(gainNode, t, a, peak, d, end = 0.0001) {
  const g = gainNode.gain;
  g.setValueAtTime(0.0001, t);
  g.exponentialRampToValueAtTime(Math.max(peak, 0.0001), t + a);
  g.exponentialRampToValueAtTime(end, t + a + d);
}

// ---------- ambience: low room tone + candle crackle + rare distant murmur ----------
function startAmbient() {
  const c = ac();
  if (!c || ambientOn || muted) return;
  ambientOn = true;

  // room tone: looping brown noise through a lowpass, very quiet
  const room = c.createBufferSource();
  room.buffer = brownBuffer(4);
  room.loop = true;
  const roomFilter = c.createBiquadFilter();
  roomFilter.type = 'lowpass';
  roomFilter.frequency.value = 220;
  const roomGain = c.createGain();
  roomGain.gain.value = 0.055;
  room.connect(roomFilter).connect(roomGain).connect(master);
  room.start();

  // slow swell LFO on the room tone — the room breathes
  const lfo = c.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = c.createGain();
  lfoGain.gain.value = 0.02;
  lfo.connect(lfoGain).connect(roomGain.gain);
  lfo.start();

  // candle crackle: sparse random ticks
  const crackle = () => {
    if (!ambientOn) return;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(0.05);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800 + Math.random() * 2600;
    f.Q.value = 6;
    const g = c.createGain();
    env(g, t, 0.004, 0.05 + Math.random() * 0.06, 0.05 + Math.random() * 0.05);
    src.connect(f).connect(g).connect(master);
    src.start(t);
    src.stop(t + 0.12);
    setTimeout(crackle, 250 + Math.random() * 1400);
  };
  crackle();

// ---------- distant music: karplus-strong plucks, sparse and venetian ----------
function pluck(freq, when, vol = 0.1, bright = 0.5) {
  const c = ac();
  const sr = c.sampleRate;
  const n = Math.round(sr / freq);
  const len = sr * 1.6;
  const buf = c.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  // seed the delay line with noise
  const line = new Float32Array(n);
  for (let i = 0; i < n; i++) line[i] = (Math.random() * 2 - 1) * (i < n * bright ? 1 : 0.3);
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const cur = line[idx];
    const nxt = line[(idx + 1) % n];
    // damping filter — the string decay
    const v = 0.996 * 0.5 * (cur + nxt);
    line[idx] = v;
    d[i] = cur;
    idx = (idx + 1) % n;
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const g = c.createGain();
  g.gain.value = vol;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 2600;
  src.connect(f).connect(g).connect(master);
  src.start(c.currentTime + when);
}

// D minor, the venetian baroque key. sparse phrases, long silences.
const SCALE = [146.83, 174.61, 196, 220, 233.08, 293.66, 349.23]; // d f g a bb d' f'
function musicLoop() {
  if (!ambientOn) return;
  const phraseLen = 2 + Math.floor(Math.random() * 3);
  let t = 0.1;
  for (let i = 0; i < phraseLen; i++) {
    const note = SCALE[Math.floor(Math.random() * SCALE.length)];
    pluck(note, t, 0.05 + Math.random() * 0.035, 0.4 + Math.random() * 0.4);
    // occasional octave double, like a mandolin course
    if (Math.random() < 0.3) pluck(note * 2, t + 0.01, 0.02, 0.3);
    t += 0.45 + Math.random() * 0.8;
  }
  // long silence between phrases — the music is a neighbor's, not yours
  setTimeout(musicLoop, (t + 6 + Math.random() * 14) * 1000);
}

  setTimeout(musicLoop, 2500 + Math.random() * 3000);
}

// ---------- sfx ----------
function blip(freq, type, attack, peak, decay, when = 0, dest = null) {
  const c = ac();
  if (!c || muted) return;
  const t = c.currentTime + when;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  const g = c.createGain();
  env(g, t, attack, peak, decay);
  o.connect(g).connect(dest || master);
  o.start(t);
  o.stop(t + attack + decay + 0.05);
  return o;
}

function noiseHit(filterFreq, q, attack, peak, decay, when = 0, type = 'bandpass') {
  const c = ac();
  if (!c || muted) return null;
  const t = c.currentTime + when;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(Math.max(0.3, attack + decay + 0.1));
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = filterFreq;
  f.Q.value = q;
  const g = c.createGain();
  env(g, t, attack, peak, decay);
  src.connect(f).connect(g).connect(master);
  src.start(t);
  src.stop(t + attack + decay + 0.1);
  return { src, f, g, t };
}

// wax stamp: deep thunk — low sine drop + noise thud
export function waxStamp() {
  const c = ac();
  if (!c || muted) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(48, t + 0.16);
  const g = c.createGain();
  env(g, t, 0.005, 0.65, 0.28);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + 0.35);
  noiseHit(300, 1.2, 0.004, 0.4, 0.12, 0, 'lowpass');
}

// envelope drop into the lion's mouth: hollow wooden knock
export function envelopeDrop() {
  blip(210, 'triangle', 0.004, 0.35, 0.11);
  blip(140, 'sine', 0.004, 0.3, 0.16, 0.012);
  noiseHit(900, 2.5, 0.002, 0.18, 0.06);
}

// paper rustle: bright noise swish
export function paperRustle() {
  const c = ac();
  if (!c || muted) return;
  const n = noiseHit(2400, 0.7, 0.03, 0.16, 0.22);
  if (n) {
    n.f.frequency.setValueAtTime(1400, n.t);
    n.f.frequency.exponentialRampToValueAtTime(3800, n.t + 0.2);
  }
}

// coin clinks: metallic sine cluster, n coins
export function coinClink(n = 3) {
  for (let i = 0; i < n; i++) {
    const when = i * (0.07 + Math.random() * 0.05);
    const base = 2600 + Math.random() * 1400;
    blip(base, 'sine', 0.002, 0.14, 0.09, when);
    blip(base * 1.51, 'sine', 0.002, 0.07, 0.07, when);
  }
}

// the crack of a broken seal: sharp snap then splintering
export function crackSnap() {
  const c = ac();
  if (!c || muted) return;
  noiseHit(3200, 1.4, 0.001, 0.55, 0.05, 0, 'highpass');
  noiseHit(1100, 2.5, 0.002, 0.3, 0.12, 0.03);
  blip(90, 'sine', 0.004, 0.3, 0.2, 0.01);
}

// soft verification chime — the seal holds
export function sealHolds() {
  blip(523, 'sine', 0.01, 0.16, 0.5);
  blip(784, 'sine', 0.01, 0.12, 0.6, 0.09);
}

// inquisitor drum — tension when the audit comes
export function inquisitorDrum() {
  blip(72, 'sine', 0.006, 0.5, 0.4);
  blip(72, 'sine', 0.006, 0.4, 0.5, 0.28);
  noiseHit(200, 1, 0.004, 0.2, 0.3, 0, 'lowpass');
}

// win stinger: small rising figure
export function winStinger() {
  blip(392, 'triangle', 0.01, 0.15, 0.3);
  blip(523, 'triangle', 0.01, 0.15, 0.35, 0.1);
  blip(659, 'triangle', 0.01, 0.14, 0.55, 0.2);
}

// lose stinger: falling minor second, low
export function loseStinger() {
  blip(220, 'triangle', 0.01, 0.13, 0.4);
  blip(196, 'triangle', 0.01, 0.13, 0.6, 0.22);
  blip(98, 'sine', 0.01, 0.16, 0.7, 0.3);
}

// title bell: deep venetian bell
export function titleBell() {
  const c = ac();
  if (!c || muted) return;
  const t = c.currentTime;
  [0, 0.5, 1.19, 1.51].forEach((ratio, i) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = 196 * (1 + ratio);
    const g = c.createGain();
    const peak = [0.22, 0.1, 0.06, 0.05][i];
    env(g, t, 0.005, peak, 2.2 - i * 0.3);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + 2.5);
  });
}

// forbidden tension swell under the tamper window
export function tensionSwell() {
  const c = ac();
  if (!c || muted) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = 55;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 240;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.12, t + 1.4);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
  o.connect(f).connect(g).connect(master);
  o.start(t); o.stop(t + 3.3);
}

// whispered gasp for a caught tamper — breathy noise
export function gasp() {
  const c = ac();
  if (!c || muted) return;
  const n = noiseHit(1000, 0.6, 0.09, 0.2, 0.4, 0, 'bandpass');
  if (n) {
    n.f.frequency.setValueAtTime(700, n.t);
    n.f.frequency.exponentialRampToValueAtTime(1600, n.t + 0.35);
  }
}

// ---------- tactile micro-SFX ----------

// bid dial: brass ratchet tick — pitch rises gently across the track.
// throttled so a fast scrub plays a rattle, not a wall of ticks.
let lastTick = 0;
export function dialTick(ratio = 0.5) {
  const now = performance.now();
  if (now - lastTick < 45) return;
  lastTick = now;
  const c = ac();
  if (!c || muted) return;
  const r = Math.max(0, Math.min(1, ratio));
  blip(1150 + r * 900, 'square', 0.001, 0.055, 0.03);
  noiseHit(2600 + r * 1200, 8, 0.001, 0.03, 0.02);
}

// accusation pin: sharp metallic jab + a wax pierce.
export function pinJab() {
  const c = ac();
  if (!c || muted) return;
  blip(3400, 'sine', 0.001, 0.16, 0.05);
  blip(5100, 'sine', 0.001, 0.09, 0.04, 0.004);
  noiseHit(1500, 1.2, 0.003, 0.22, 0.1, 0.012);
}

// candle snuff: a brief breath of smoke between lots.
export function candleSnuff() {
  const c = ac();
  if (!c || muted) return;
  const n = noiseHit(900, 0.5, 0.02, 0.2, 0.5, 0, 'lowpass');
  if (n) {
    n.f.frequency.setValueAtTime(1200, n.t);
    n.f.frequency.exponentialRampToValueAtTime(300, n.t + 0.45);
  }
}

// envelope slide across the baize: soft papery velvet brush.
export function cardSlide() {
  const c = ac();
  if (!c || muted) return;
  const n = noiseHit(1900, 0.8, 0.04, 0.13, 0.3);
  if (n) {
    n.f.frequency.setValueAtTime(1000, n.t);
    n.f.frequency.exponentialRampToValueAtTime(2900, n.t + 0.28);
  }
}

// second appraiser: a delicate crystal ring as the lens lifts.
export function loupeChime() {
  const c = ac();
  if (!c || muted) return;
  blip(2750, 'sine', 0.003, 0.12, 0.9);
  blip(4125, 'sine', 0.003, 0.06, 0.7, 0.04);
  blip(1830, 'sine', 0.004, 0.05, 0.6, 0.02);
}

// ---------- lifecycle ----------
// capture hook: a recorder can tap the master bus (used when filming gameplay)
export function audioTap() {
  const c = ac();
  if (!c) return null;
  const dest = c.createMediaStreamDestination();
  master.connect(dest);
  return dest.stream;
}

export function unlockAudio() {
  const c = ac();
  if (c) startAmbient();
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.55;
}

// balance scale: a small brass fulcrum creak pitched by tilt direction.
export function scaleCreak(tiltDir) {
  const c = ac();
  if (!c || muted) return;
  blip(520 + Math.abs(tiltDir) * 160, 'triangle', 0.006, 0.05, 0.14);
  noiseHit(2400, 3, 0.006, 0.03, 0.1);
}

// wax melt: soft sizzle tick, brighter as heat rises.
export function waxSizzle(heat = 0.5) {
  const c = ac();
  if (!c || muted) return;
  noiseHit(3200 + heat * 2600, 2.2, 0.004, 0.05 + heat * 0.05, 0.09);
}

// heated knife under the seal: crisp metallic scrape.
export function knifeSlide() {
  const c = ac();
  if (!c || muted) return;
  const n = noiseHit(3600, 1.6, 0.004, 0.12, 0.22);
  if (n) {
    n.f.frequency.setValueAtTime(2600, n.t);
    n.f.frequency.exponentialRampToValueAtTime(5600, n.t + 0.2);
  }
  blip(4800, 'sine', 0.002, 0.04, 0.1);
}

// tamper heartbeat: low muffled double-thump.
export function heartbeat() {
  const c = ac();
  if (!c || muted) return;
  const t = c.currentTime;
  for (const [when, pk] of [[0, 0.22], [0.16, 0.15]]) {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(70, t + when);
    o.frequency.exponentialRampToValueAtTime(38, t + when + 0.1);
    const g = c.createGain();
    env(g, t + when, 0.006, pk, 0.14);
    o.connect(g).connect(master);
    o.start(t + when); o.stop(t + when + 0.2);
  }
}

// void verdict: heavy low slam layered under a sharp wax crack.
export function voidImpact() {
  const c = ac();
  if (!c || muted) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(120, t);
  o.frequency.exponentialRampToValueAtTime(30, t + 0.3);
  const g = c.createGain();
  env(g, t, 0.004, 0.8, 0.45);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + 0.5);
  noiseHit(500, 1.5, 0.003, 0.5, 0.28, 0, 'lowpass');
  noiseHit(3400, 2.5, 0.002, 0.3, 0.1);
  blip(2100, 'square', 0.001, 0.1, 0.07);
}
