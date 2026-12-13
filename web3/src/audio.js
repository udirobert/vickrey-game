// Vickrey — The Perfect Seal: room audio engine.
// One master chain (glue + limiter ceiling), music/voice/sfx buses,
// voice ducks music with a lead so the line itself is heard first.
// Everything is pre-generated static media; no keys, no network services.

const CLIP_BASE = '/audio/';

const state = {
  ctx: null,
  master: null,
  buses: null,
  buffers: new Map(),
  unlocked: false,
  muted: typeof localStorage !== 'undefined' && localStorage.getItem('vickrey-muted') === '1',
  musicEl: null,
  musicStarted: false,
  duckTimer: null,
  activeVoices: 0,
};

function ensureContext() {
  if (state.ctx) return state.ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();

  // master chain: input gain -> glue compressor -> limiter -> destination
  const input = ctx.createGain();
  input.gain.value = 1.0;
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -15;
  glue.knee.value = 14;
  glue.ratio.value = 4;
  glue.attack.value = 0.006;
  glue.release.value = 0.18;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.knee.value = 2;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.06;
  input.connect(glue);
  glue.connect(limiter);
  limiter.connect(ctx.destination);

  // capture tee: the mastered stream as a recordable MediaStream. Used by the
  // trailer/pitch capture pipeline; harmless in normal play.
  const tapDest = ctx.createMediaStreamDestination();
  limiter.connect(tapDest);
  window.__audioTap = () => tapDest.stream;

  const buses = {};
  for (const name of ['music', 'voice', 'sfx']) {
    const volume = ctx.createGain();
    const duck = ctx.createGain();
    volume.connect(duck);
    duck.connect(input);
    buses[name] = { volume, duck };
  }
  // balance: music sits under everything; sfx present; voice leads
  buses.music.volume.gain.value = 0.9;
  buses.sfx.volume.gain.value = 1.0;
  buses.voice.volume.gain.value = 1.0;

  state.ctx = ctx;
  state.master = input;
  state.buses = buses;
  return ctx;
}

function applyMute() {
  if (!state.ctx) return;
  const t = state.ctx.currentTime;
  for (const bus of Object.values(state.buses)) {
    bus.volume.gain.cancelScheduledValues(t);
    bus.volume.gain.setTargetAtTime(state.muted ? 0 : bus === state.buses.music ? 0.9 : 1.0, t, 0.05);
  }
}

export function unlockAudio() {
  const ctx = ensureContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  if (!state.unlocked) {
    state.unlocked = true;
    applyMute();
  }
}

export function isMuted() {
  return state.muted;
}

export function setMuted(muted) {
  state.muted = !!muted;
  try { localStorage.setItem('vickrey-muted', state.muted ? '1' : '0'); } catch {}
  applyMute();
}

export function toggleMuted() {
  setMuted(!state.muted);
  return state.muted;
}

async function loadBuffer(name) {
  if (state.buffers.has(name)) return state.buffers.get(name);
  const ctx = ensureContext();
  if (!ctx) return null;
  try {
    const res = await fetch(`${CLIP_BASE}${name}.mp3`);
    if (!res.ok) return null;
    const raw = await res.arrayBuffer();
    const buf = await ctx.decodeAudioData(raw);
    state.buffers.set(name, buf);
    return buf;
  } catch {
    return null;
  }
}

function duckMusic(amount = 0.42, holdSec = 1.6) {
  if (!state.ctx) return;
  const t = state.ctx.currentTime;
  const duck = state.buses.music.duck.gain;
  duck.cancelScheduledValues(t);
  // lead: hold unity briefly so the cause of the duck is heard first
  duck.setValueAtTime(duck.value, t);
  duck.linearRampToValueAtTime(amount, t + 0.12 + 0.25);
  duck.setTargetAtTime(1.0, t + 0.12 + holdSec, 0.45);
}

export async function playSfx(name, { volume = 1.0, rate = 1.0 } = {}) {
  const ctx = ensureContext();
  if (!ctx || state.muted) return;
  const buf = await loadBuffer(name);
  if (!buf) return;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate * (0.98 + Math.random() * 0.04);
  const g = ctx.createGain();
  g.gain.value = volume;
  src.connect(g);
  g.connect(state.buses.sfx.volume);
  src.start();
}

function announceSpeech(clip, active) {
  try {
    window.dispatchEvent(new CustomEvent('vickrey-speech', { detail: { clip, active } }));
  } catch { /* non-browser contexts */ }
}

export async function playVoice(name, { onended } = {}) {
  const ctx = ensureContext();
  if (!ctx || state.muted) { onended?.(); return; }
  const buf = await loadBuffer(name);
  if (!buf) { onended?.(); return; }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(state.buses.voice.volume);
  duckMusic(0.42, Math.max(1.2, buf.duration * 0.7));
  state.activeVoices += 1;
  announceSpeech(name, true);
  src.onended = () => {
    state.activeVoices = Math.max(0, state.activeVoices - 1);
    src.disconnect();
    announceSpeech(name, false);
    onended?.();
  };
  src.start();
}

// play reaction lines in sequence with a beat of silence between speakers
export function playVoiceSequence(names) {
  if (!names.length) return;
  const [first, ...rest] = names;
  playVoice(first, { onended: () => { if (rest.length) setTimeout(() => playVoiceSequence(rest), 650); } });
}

// play runtime-generated audio (arraybuffer) through the voice bus —
// same ducking, same speech announcements as prebaked lines
export async function playVoiceData(name, data, { onended } = {}) {
  const ctx = ensureContext();
  if (!ctx || state.muted) { onended?.(); return; }
  try {
    const buf = await ctx.decodeAudioData(data.slice(0));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(state.buses.voice.volume);
    duckMusic(0.42, Math.max(1.2, buf.duration * 0.7));
    state.activeVoices += 1;
    announceSpeech(name, true);
    src.onended = () => {
      state.activeVoices = Math.max(0, state.activeVoices - 1);
      src.disconnect();
      announceSpeech(name, false);
      onended?.();
    };
    src.start();
  } catch {
    onended?.();
  }
}

export function startAmbient() {
  const ctx = ensureContext();
  if (!ctx || state.musicStarted) return;
  state.musicStarted = true;
  const el = new Audio(`${CLIP_BASE}table-ambient.mp3`);
  el.loop = true;
  el.crossOrigin = 'anonymous';
  const node = ctx.createMediaElementSource(el);
  node.connect(state.buses.music.volume);
  el.volume = 1.0;
  state.musicEl = el;
  const tryPlay = () => el.play().catch(() => {});
  if (ctx.state === 'running') tryPlay();
  else ctx.resume().then(tryPlay).catch(() => {});
}

// reaction-line lookup: exact game line text -> clip name
export const VOICE_LINES = {
  'You listened to the object.': 'veridio-listened',
  'Glory still receives an invoice.': 'veridio-invoice',
  'The room will remember the invoice.': 'veridio-remember',
  'A thing has a price. I merely listened.': 'veridio-price',
  'Exactness is its own vanity.': 'veridio-vanity',
  'At last, a room as honest as arithmetic.': 'veridio-honest-room',
  'At last, somebody understands glory.': 'donna-glory',
  'A timid victory is still a victory.': 'donna-timid',
  'Worth is what the room remembers.': 'donna-worth',
  'Arithmetic dressed as victory. How pale.': 'donna-pale',
  'Even mathematics kneels to appetite.': 'donna-kneels',
  'Careful. You bid like a knife.': 'gobbo-knife',
  'Low hands can carry sharp envelopes.': 'gobbo-sharp-can',
  'Low hands still carry sharp envelopes.': 'gobbo-sharp-still',
  'No paper to bend. Only arithmetic.': 'gobbo-arithmetic',
  'No paper to bend. So I bent the number.': 'gobbo-bent',
};

// verification surface: read-only view of the engine state
export function audioDebug() {
  return {
    unlocked: state.unlocked,
    muted: state.muted,
    buffers: state.buffers.size,
    bufferNames: [...state.buffers.keys()],
    musicStarted: state.musicStarted,
    musicPlaying: !!(state.musicEl && !state.musicEl.paused),
    ctxState: state.ctx?.state || 'none',
    activeVoices: state.activeVoices,
  };
}

export function clipsForReactions(reactions) {
  if (!reactions?.length) return [];
  return reactions.map(({ line }) => VOICE_LINES[line]).filter(Boolean);
}
