// VICKREY — a masquerade of sealed bids.
// Tactile tabletop state machine: one stage, four grounded regions,
// every verb a touch, drag or stamp. No scrolling, no walls of prose.
import { createNight, createRound, sealAll, playerTamper, revealRound, secondAppraisal, whisperRead, WHISPER_COST } from './game.js';
import { dateSeed, makeRng } from './rng.js';
import { makeNonce } from './commit.js';
import { OPPONENTS } from './opponents.js';
import { FLAVOR, HIDDEN_PROP_REVEAL, ROUND_COUNT, VOICE } from './content.js';
import { loadLedger, blankLedger, carriedGrudges, recordDawn, nextOpenerIdx } from './ledger.js';
import { unlockAudio, setMuted, audioTap, waxStamp, envelopeDrop, paperRustle, coinClink,
         crackSnap, sealHolds, inquisitorDrum, winStinger, loseStinger, titleBell,
         tensionSwell, gasp, dialTick, pinJab, candleSnuff, cardSlide, loupeChime,
         scaleCreak, heartbeat, voidImpact } from './audio.js';
import { svgCandles, svgLionMouth, svgMask, svgLotRelic, svgEnvelope,
         svgLoupe, svgClerkHand, svgBell, svgWhisperEar, svgCoinStack,
         svgBalanceScale } from './illustrations.js';
import { createFx } from './fx.js';
import { createCamera } from './camera.js';
import { createRivalBrain } from './rival-bt.js';
import { mountForgery } from './forgery.js';
import { ROOM_IMG } from './portraits.js';

// ---------- Remix SDK host bridge ----------
const sdk = window.RemixSDK || {
  ready: async () => ({ player: null }),
  onPlay: () => {},
  onToggleMute: () => {},
  hapticFeedback: () => {},
  singlePlayer: { actions: { gameOver: () => {} } },
};
const hasHost = !!window.RemixSDK;
let isMuted = false;
{
  const unlock = () => { unlockAudio(); document.removeEventListener('pointerdown', unlock); };
  document.addEventListener('pointerdown', unlock);
  try { sdk.onToggleMute((m) => setMuted(!!m)); } catch (e) {}
  window.__audioTap = audioTap;
}
let gameOverSent = false;

// ---------- helpers ----------
const $ = (sel, root = document) => root.querySelector(sel);
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}
const wait = (ms) => new Promise(r => setTimeout(r, ms));
function button(label, cls, onClick) {
  const b = el('button', `btn ${cls || ''}`, label);
  b.onclick = onClick;
  return b;
}
const shortHash = (h) => h ? h.slice(0, 8) : '—';
// a crack belongs to whichever envelope the knife was in
const forgedCrackOn = (id) => round && round.playerForgeTarget === id && !!round.playerCrackVisible;
const rivalCracked = (id, p) => !!p.crackSeen || forgedCrackOn(id);
const ownCracked = () => !!round && !!round.playerCrackVisible && (round.playerForgeTarget || 'player') === 'player';
const nameOf = (id) => id === 'player' ? 'You' : OPPONENTS.find(o => o.id === id).name;
const haptic = (s = 'light') => { try { sdk.hapticFeedback(s); } catch (e) {} };
const center = (r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

// ---------- game state ----------
const seed = dateSeed();
const night = createNight(seed, { openerIdx: nextOpenerIdx(seed) });
const rng = makeRng(seed ^ 0xbeef);
let roundIdx = 0;
let round = null;
let bidTouched = false;
let purseShown = night.purse;

const ledger = loadLedger() || blankLedger();
{
  const carried = carriedGrudges();
  for (const id of ['count', 'braggart', 'gobbo']) {
    if (carried[id] > 0) night.memory[id].grudge = carried[id];
  }
}

// ---------- stage ----------
const app = document.getElementById('app');
app.innerHTML = `
<div class="stage" id="stage">
  <div class="room-bg"></div>
  <canvas class="fx-bg"></canvas>
  <div class="topbar">
    <div class="candelabra" id="candelabra"></div>
    <div class="lot-badge" id="lot-badge">VICKREY</div>
    <button class="mute-btn" id="mute-btn" aria-label="mute">&#9835;</button>
  </div>
  <div class="world" id="world">
    <div class="mid" id="mid"></div>
    <div class="baize" id="baize"></div>
  </div>
  <div class="bottombar">
    <div class="purse" id="purse"><div class="purse-coins" id="purse-coins"></div><div class="purse-num" id="purse-num">100</div></div>
    <div class="action-dock" id="dock"></div>
  </div>
  <canvas class="fx-fg"></canvas>
</div>`;
const stage = $('#stage');
const mid = $('#mid');
const baize = $('#baize');
const dock = $('#dock');
const fx = createFx($('.fx-bg'), $('.fx-fg'));
$('.room-bg').style.backgroundImage = 'url(' + ROOM_IMG + ')';
const purseRect = () => $('#purse').getBoundingClientRect();
const camera = createCamera($('#world'));

// ---------- unified frame loop: camera + rival brain + forgery ----------
let phase = 'boot';
let brain = null;
let forgery = null;
const pointer = { x: 0, y: 0, t: -1e9 };
stage.addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = performance.now(); });
const RIVAL_IDS = ['count', 'braggart', 'gobbo'];
let camLast = performance.now();
function frameLoop(now) {
  const dt = Math.min(0.05, (now - camLast) / 1000); camLast = now;
  const frozen = camera.tick(dt, now);
  const lightOn = phase === 'tells' && (now - pointer.t) < 1400;
  fx.setCandleLight(pointer.x, pointer.y, lightOn);
  if (phase === 'tells' && lightOn) {
    const sr = stage.getBoundingClientRect();
    camera.parallax((pointer.x - (sr.x + sr.width / 2)) / (sr.width / 2), (pointer.y - (sr.y + sr.height / 2)) / (sr.height / 2));
  }
  if (brain && !frozen) {
    const envRects = {};
    if (phase === 'tells') {
      document.querySelectorAll('.rival-env').forEach(e2 => { envRects[e2.dataset.id] = e2.getBoundingClientRect(); });
    }
    brain.tick(dt, { phase, lightX: pointer.x, lightY: pointer.y, lightActive: lightOn, envRects });
    if (phase === 'tells') {
      for (const id of RIVAL_IDS) {
        const a = brain.getAgent(id);
        const mask = $(`.rival-mask[data-id="${id}"]`);
        if (mask) {
          mask.classList.toggle('bt-lit-react', a.state === 'lit-react');
          mask.classList.toggle('bt-shield-seal', a.state === 'shield-seal');
        }
        const tag = $(`.tell-tag[data-id="${id}"]`);
        if (tag) tag.classList.toggle('lit', a.state !== 'idle');
        const envEl = $(`.rival-env[data-id="${id}"]`);
        if (envEl) envEl.classList.toggle('lit-crack', a.lit && a.cracked);
      }
    }
  }
  if (forgery) forgery.step(dt);
  requestAnimationFrame(frameLoop);
}
requestAnimationFrame(frameLoop);
window.__vickrey = { get round() { return round; }, get brain() { return brain; }, camera, fx };

// ---------- global keyboard layer ----------
const keyApi = { adjustBid: null, loupe: null, sweep: 0 };
const fireEl = (e2) => {
  if (!e2 || !document.contains(e2)) return;
  e2.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  e2.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  e2.dispatchEvent(new MouseEvent('click', { bubbles: true }));
};
const dockFire = () => { const b = $('#dock .btn'); if (b) b.click(); };
let sweepIdx = -1;
function candleToRival(id) {
  const envEl = $(`.rival-env[data-id="${id}"]`) || $(`.rival-mask[data-id="${id}"]`);
  if (!envEl) return;
  const r = envEl.getBoundingClientRect();
  pointer.x = r.x + r.width / 2; pointer.y = r.y + r.height / 2;
  pointer.t = performance.now();
}
document.addEventListener('keydown', (e) => {
  if (e.target && e.target.closest && (e.target.closest('input,textarea') || e.target.closest('.forge-station'))) return;
  const k = e.key;
  // focused role=button elements respond to Enter/Space
  const ae = document.activeElement;
  if ((k === 'Enter' || k === ' ') && ae && ae.dataset && ae.dataset.kbtn && !ae.matches('button')) {
    e.preventDefault(); fireEl(ae); return;
  }
  if (ae && ae.tagName === 'BUTTON') return; // native button activation
  if (phase === 'title' && (k === 'Enter' || k === ' ')) {
    e.preventDefault(); fireEl($('#invite-env'));
  } else if (phase === 'seal') {
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      e.preventDefault();
      const d = (e.shiftKey ? 5 : 1) * (k === 'ArrowLeft' ? -1 : 1);
      if (keyApi.adjustBid) { bidTouched = true; keyApi.adjustBid(d); }
    } else if (k === 'l' || k === 'L') { if (keyApi.loupe) keyApi.loupe(); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); dockFire(); }
  } else if (phase === 'tells') {
    const ids = RIVAL_IDS;
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      e.preventDefault();
      sweepIdx = (sweepIdx + (k === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length;
      candleToRival(ids[sweepIdx]);
    } else if (/^[123]$/.test(k)) {
      e.preventDefault();
      const id = ids[parseInt(k, 10) - 1];
      if (e.shiftKey) fireEl($(`.whisper-chip[data-id="${id}"]`));
      else fireEl($(`.rival-env[data-id="${id}"]`));
    } else if (k === 'c' || k === 'C') { fireEl($('#clerk')); }
    else if (k === 'f' || k === 'F') { fireEl($('#forge-env')); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); dockFire(); }
  } else if ((phase === 'reveal' || phase === 'settle' || phase === 'dawn') && (k === 'Enter' || k === ' ')) {
    e.preventDefault(); dockFire();
  }
});

$('#mute-btn').onclick = () => {
  isMuted = !isMuted;
  setMuted(isMuted);
  $('#mute-btn').classList.toggle('off', isMuted);
};

function updateCandles() {
  $('#candelabra').innerHTML = svgCandles(Math.max(0, ROUND_COUNT - roundIdx));
  fx.setCandleLevel(Math.max(0, ROUND_COUNT - roundIdx) / ROUND_COUNT);
  $('#lot-badge').textContent = roundIdx < ROUND_COUNT ? `LOT ${['I','II','III','IV','V','VI','VII'][roundIdx]}/VII` : 'DAWN';
}
function setPurse(v, animate = true) {
  const elNum = $('#purse-num');
  $('#purse-coins').innerHTML = svgCoinStack(v);
  if (!animate) { purseShown = v; elNum.textContent = v; return; }
  const from = purseShown; purseShown = v;
  const t0 = performance.now();
  (function roll(now) {
    const k = Math.min(1, (now - t0) / 700);
    elNum.textContent = Math.round(from + (v - from) * k);
    if (k < 1) requestAnimationFrame(roll);
  })(t0);
  elNum.classList.remove('up', 'down');
  void elNum.offsetWidth;
  elNum.classList.add(v >= from ? 'up' : 'down');
}
setPurse(night.purse, false);

function spend(cost, labelEl, restoreLabel) {
  if (night.purse < cost) {
    labelEl.classList.add('shake');
    const t = labelEl.textContent;
    labelEl.textContent = 'SHORT';
    setTimeout(() => { labelEl.textContent = restoreLabel || t; labelEl.classList.remove('shake'); }, 900);
    return false;
  }
  night.purse -= cost;
  setPurse(night.purse);
  return true;
}
function rivalsRow(opts = {}) {
  return `<div class="rivals-row">${OPPONENTS.map(o => {
    const p = round && round.perceive ? round.perceive[o.id] : {};
    const anim = opts.static ? null : p.anim;
    return `<div class="rival-card${opts.compact ? ' small' : ''}" data-id="${o.id}">
      <div class="rival-mask" data-id="${o.id}" role="button" tabindex="0" data-kbtn="1" aria-label="Inspect ${o.name}">${svgMask(o.id, { anim, grudge: night.memory[o.id].grudge })}</div>
      ${opts.envelopes ? `<div class="rival-env" data-id="${o.id}">${svgEnvelope({ cracked: !!p.crackSeen, accused: round && round.playerAccusations.includes(o.id) })}</div>` : ''}
      <div class="rival-badge"><span class="rival-name">${o.name}</span>${opts.whispers ? `<button class="whisper-chip" data-id="${o.id}" data-drop="whisper" aria-label="Buy a whisper of ${o.name}'s bid for ${WHISPER_COST} ducats">${svgWhisperEar()}<span>${WHISPER_COST}d</span></button>` : ''}</div>
      <div class="tell-tag" data-id="${o.id}">${p.cue || ''}</div>
      <div class="whisper-tag" data-id="${o.id}">${round && round.whispers[o.id] ? whisperText(o.id) : ''}</div>
    </div>`;
  }).join('')}</div>`;
}
function whisperText(id) {
  const { lo, hi } = whisperRead(round, id);
  const est = round.estimates.player;
  const rel = lo > est ? 'above' : hi < est ? 'below' : 'near';
  return `<span class="wpost ${rel === 'above' ? 'hi' : 'lo'}">${rel === 'above' ? '&#9650;' : rel === 'below' ? '&#9660;' : '&asymp;'} ${lo}&#8211;${hi}d</span><span class="wline">${rel} your appraisal</span>`;
}

// ---------- title ----------
function title() {
  phase = 'title';
  brain = null; forgery = null;
  fx.clearSecondPriceArc();
  stage.classList.remove('has-arc');
  camera.reset(9);
  stage.classList.add('is-title');
  stage.classList.remove('is-dawn');
  fx.setDawn(false); fx.setTension(0); fx.setCandleLevel(1);
  mid.innerHTML = `
    <div class="title-lion" id="title-lion">${svgLionMouth()}</div>
    <div class="rivals-row title-rivals">${OPPONENTS.map(o => `<div class="rival-card small"><div class="rival-mask breathe">${svgMask(o.id, { grudge: night.memory[o.id].grudge })}</div></div>`).join('')}</div>`;
  baize.innerHTML = `
    <div class="title-crest">VICKREY</div>
    <div class="title-sub">Everyone seals a bid. The wax remembers.</div>
    <div class="title-how">Highest bid wins — and pays the <b>second-highest</b>. Catch a cracked seal.</div>
    ${ledger.nights > 0 ? `<div class="title-ledger">Night ${ledger.nights + 1} · Best ${ledger.bestPurse}d</div>` : ''}
    <div class="invite-env" id="invite-env" role="button" tabindex="0" data-kbtn="1" aria-label="Break the seal to enter">${svgEnvelope({})}<div class="invite-label">BREAK THE SEAL</div></div>`;
  dock.innerHTML = '';
  updateCandles();
  $('#lot-badge').textContent = 'VICKREY';
  $('#candelabra').innerHTML = svgCandles(7);
  const inv = $('#invite-env');
  inv.addEventListener('pointerdown', () => {
    inv.classList.add('breaking');
    haptic('medium');
    waxStamp();
    setTimeout(() => {
      const r = inv.getBoundingClientRect();
      fx.waxShatter(r.x + r.width / 2, r.y + r.height / 2, 18);
      fx.stampRing(r.x + r.width / 2, r.y + r.height / 2);
      titleBell();
    }, 120);
    setTimeout(startRound, 360);
  }, { once: true });
}

// ---------- phase 1: appraise & seal ----------
function startRound() {
  stage.classList.remove('is-title');
  round = createRound(night, roundIdx, rng);
  bidTouched = false;
  sealPhase();
}

function sealPhase() {
  phase = 'seal';
  fx.setTension(0);
  const first = round.roundIdx === 0;
  const lot = round.lot;
  const est = round.estimates.player;
  updateCandles();
  mid.innerHTML = `
    <div class="lion-hero" id="lion" role="button" tabindex="0" data-kbtn="1" aria-label="Feed sealed bid to the Lion">${svgLionMouth()}<div class="lion-cue">&#8593; DRAG BID TO LION</div></div>`;
  baize.innerHTML = `
    <div class="lot-row">
      <div class="lot-relic">${svgLotRelic(lot.icon, lot.unsounded)}</div>
      <div class="lot-info">
        <div class="lot-name">${lot.name}</div>
        <div class="lot-chips">${lot.props.map(p => `<span class="chip">${p.toUpperCase()}</span>`).join('')}<span class="chip mystery">? ${lot.hidden.toUpperCase()}</span></div>
        <div class="appr-pill${lot.unsounded ? ' unsounded' : ''}" id="appr-pill">WORTH &asymp; <b id="appr-num">${est}</b>d ${lot.unsounded ? '<i>UNSOUNDED</i>' : ''}</div>
      </div>
      ${first ? '' : `<button class="prop loupe-prop" id="loupe" data-drop="loupe" aria-label="Hire second appraiser for 4 ducats">${svgLoupe()}<span class="prop-price">4d</span></button>`}
    </div>
    <div class="rule-line${first ? '' : ' compact'}">${first ? 'Highest bid wins — and pays the <b>second-highest</b> bid, never its own.' : 'WINNER PAYS THE 2ND-HIGHEST BID'}</div>
    <div class="scale-slot" id="scale-slot">${svgBalanceScale(est, est, lot.unsounded)}</div>
    <div class="env-zone">
      <div class="player-env" id="player-env" role="button" tabindex="0" data-kbtn="1" aria-label="Drag or press Enter to seal and feed bid to Lion">${svgEnvelope({})}<div class="env-bidnum" id="env-bidnum" role="button" tabindex="0" data-kbtn="1" aria-label="Edit bid amount">${est}</div></div>
      <div class="env-mini-coins">${svgCoinStack(est)}</div>
      <div class="bid-compare" id="bid-compare">FAIR</div>
    </div>
    <div class="bid-dial">
      <button class="dial-btn" data-d="-5">&#8722;5</button>
      <button class="dial-btn" data-d="-1">&#8722;1</button>
      <div class="dial-track" id="dial-track"><div class="dial-fill" id="dial-fill"></div><div class="dial-knob" id="dial-knob"></div></div>
      <button class="dial-btn" data-d="1">+1</button>
      <button class="dial-btn" data-d="5">+5</button>
    </div>`;
  dock.innerHTML = '';
  dock.append(button('SEAL &amp; FEED', 'primary', () => feedEnvelope()));

  const max = () => Math.round(round.estimates.player * 1.8);
  let bid = est;
  const track = $('#dial-track'), knob = $('#dial-knob'), fill = $('#dial-fill');
  function setBid(v, silent = false) {
    bid = Math.max(1, Math.min(max(), Math.round(v)));
    $('#env-bidnum').textContent = bid;
    const ratio = (bid - 1) / (max() - 1);
    knob.style.left = `calc(${(ratio * 100).toFixed(1)}% - 9px)`;
    fill.style.width = `${(ratio * 100).toFixed(1)}%`;
    $('.env-mini-coins').innerHTML = svgCoinStack(bid);
    const diff = bid - round.estimates.player;
    const cmp = $('#bid-compare');
    cmp.textContent = diff === 0 ? 'FAIR' : diff > 0 ? `+${diff} ABOVE` : `${diff} BELOW`;
    cmp.className = 'bid-compare ' + (diff === 0 ? 'fair' : diff > 0 ? 'above' : 'below');
    const scaleSlot = $('#scale-slot');
    if (scaleSlot) {
      const prevAngle = scaleSlot._angle || 0;
      scaleSlot.innerHTML = svgBalanceScale(bid, round.estimates.player, lot.unsounded);
      const newAngle = (bid - round.estimates.player) / Math.max(1, round.estimates.player);
      scaleSlot._angle = newAngle;
      if (!silent && Math.abs(newAngle - prevAngle) > 0.18) scaleCreak(Math.sign(newAngle - prevAngle));
    }
    if (!silent) { dialTick(ratio); haptic('light'); }
  }
  setBid(bid, true);
  keyApi.adjustBid = (d) => { bidTouched = true; setBid(bid + d); };
  track.addEventListener('pointerdown', (e) => {
    track.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const r = track.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (ev.clientX - r.x) / r.width));
      bidTouched = true;
      setBid(1 + ratio * (max() - 1));
    };
    move(e);
    track.onpointermove = move;
    track.onpointerup = () => { track.onpointermove = null; };
  });
  document.querySelectorAll('.dial-btn').forEach(b => b.onclick = () => { bidTouched = true; setBid(bid + parseInt(b.dataset.d, 10)); });
  $('#env-bidnum').onclick = () => {
    const v = prompt('Bid in ducats:', String(bid));
    if (v != null) { bidTouched = true; setBid(parseInt(v, 10) || bid); }
  };

  // second appraiser — the brass loupe
  const loupe = $('#loupe');
  if (loupe) loupe.onclick = () => {
    if (round.secondAppraisalUsed) return;
    if (night.purse < 4) {
      loupe.classList.add('shake');
      const t = loupe.querySelector('.prop-price');
      t.textContent = 'SHORT'; setTimeout(() => { t.textContent = '4d'; loupe.classList.remove('shake'); }, 900);
      return;
    }
    round.secondAppraisalUsed = true;
    night.purse -= 4;
    fx.flyCoins(purseRect(), loupe.getBoundingClientRect(), 4, () => coinClink(2));
    setPurse(night.purse);
    loupe.classList.add('used');
    loupe.querySelector('.prop-price').textContent = 'USED';
    loupeChime();
    const prevEst = est;
    const refined = secondAppraisal(lot, prevEst, rng);
    round.estimates.player = refined;
    $('#appr-num').textContent = refined;
    $('#appr-pill').classList.add('refined');
    if (!bidTouched) setBid(refined, true);
    else setBid(bid, true);
  };
  keyApi.loupe = loupe ? () => loupe.click() : null;

  // lion eyes track the pointer
  const lion = $('#lion');
  const pupils = lion.querySelectorAll('.lion-pupil');
  const lionRect = () => lion.getBoundingClientRect();
  stage.addEventListener('pointermove', trackEyes);
  function trackEyes(e) {
    if (!document.contains(lion)) { stage.removeEventListener('pointermove', trackEyes); return; }
    const r = lionRect();
    for (const p of pupils) {
      const pr = p.getBoundingClientRect();
      const dx = Math.max(-3, Math.min(3, (e.clientX - (pr.x + pr.width / 2)) / 22));
      const dy = Math.max(-2, Math.min(2, (e.clientY - (pr.y + pr.height / 2)) / 22));
      p.style.transform = `translate(${dx}px,${dy}px)`;
    }
  }

  // ---------- drag the envelope to the lion ----------
  const env = $('#player-env');
  let dragging = false, moved = false;
  let startX = 0, startY = 0;
  env.addEventListener('pointerdown', (e) => {
    if (round.playerBid != null) return;
    dragging = true; moved = false;
    startX = e.clientX; startY = e.clientY; env._dx = 0; env._dy = 0;
    env.setPointerCapture(e.pointerId);
    env.classList.add('lift');
    cardSlide();
    haptic('light');
  });
  env.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    moved = true;
    env._dx = e.clientX - startX; env._dy = e.clientY - startY;
    env.style.transform = `translate(${env._dx}px, ${env._dy}px) rotate(${env._dx / -14}deg) scale(1.06)`;
    const r = lionRect();
    const near = e.clientY < r.bottom + 30 && e.clientX > r.x - 20 && e.clientX < r.right + 20;
    lion.classList.toggle('open', near || env._dy < -60);
  });
  env.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    const r = lionRect();
    const fed = lion.classList.contains('open') || (env._dy || 0) < -70;
    lion.classList.remove('open');
    if (fed) {
      const from = env.getBoundingClientRect();
      env.classList.add('fed');
      env.style.transform = `translate(${(r.x + r.width / 2) - (from.x + from.width / 2)}px, ${(r.y + r.height / 2) - (from.y + from.height / 2) - 10}px) scale(.4)`;
      feedEnvelope();
    } else {
      env.classList.remove('lift');
      env.style.transition = 'transform .35s ease';
      env.style.transform = ''; env._dx = 0; env._dy = 0;
      setTimeout(() => env.style.transition = '', 380);
    }
  });
  lion.addEventListener('pointerdown', () => { if (round.playerBid == null) feedEnvelope(); });

  async function feedEnvelope() {
    if (round.playerBid != null) return;
    round.playerBid = bid;
    round.playerNonce = makeNonce(rng);
    haptic('medium');
    waxStamp();
    const lr = lionRect();
    fx.stampRing(lr.x + lr.width / 2, lr.y + lr.height * 0.8);
    setTimeout(envelopeDrop, 160);
    fx.smokePuff(lr.x + lr.width / 2, lr.y + lr.height * 0.75);
    lion.classList.add('snap');
    camera.kick(0.3);
    setTimeout(() => lion.classList.remove('snap'), 340);
    await sealAll(round);
    const hash = shortHash(round.seals.player.published);
    $('.lion-cue').innerHTML = `SEALED · <code>#${hash}</code>`;
    stage.removeEventListener('pointermove', trackEyes);
    setTimeout(tellsPhase, 400);
  }
}

// ---------- phase 2: the masquerade table ----------
function lot1Legend(cracked) {
  if (!cracked || round.playerAccusations.includes(cracked.id)) {
    return 'ACCUSED. RING THE BELL — THE WAX WILL BE CHECKED.';
  }
  const [sub, pos] = cracked.id === 'braggart' ? ['SHE', 'HER'] : ['HE', 'HIS'];
  return `${cracked.name.toUpperCase()}'S SEAL IS CRACKED — ${sub} SWAPPED ${pos} BID. TAP IT TO ACCUSE.`;
}
function tellsPhase() {
  phase = 'tells';
  sweepIdx = -1;
  brain = createRivalBrain(round, night.memory);
  paperRustle();
  setTimeout(paperRustle, 180);
  updateCandles();
  const first = round.roundIdx === 0;
  const cracked = OPPONENTS.find(o => round.perceive[o.id] && round.perceive[o.id].crackSeen);
  mid.innerHTML = `<div class="lion-hero idle" id="lion">${svgLionMouth()}</div>` + rivalsRow({ envelopes: false, whispers: !first });
  const lot = round.lot;
  baize.innerHTML = `
    <div class="lot-strip-recap"><b>${lot.name}</b> · &asymp; ${round.estimates.player}d · ${lot.props.map(p => p.toUpperCase()).join(' · ')}</div>
    <div class="tell-envs">
      ${OPPONENTS.map(o => {
        const p = round.perceive[o.id];
        return `<div class="tell-env-cell"><div class="rival-env${first && p.crackSeen ? ' crack-pulse' : ''}" data-id="${o.id}" role="button" tabindex="0" data-kbtn="1" aria-label="Accuse ${o.name}" aria-pressed="${round.playerAccusations.includes(o.id)}">${svgEnvelope({ cracked: rivalCracked(o.id, p), dimCrack: !!p.crackSeen && !forgedCrackOn(o.id) && !first, accused: round.playerAccusations.includes(o.id) })}</div></div>`;
      }).join('')}
    </div>
    <div class="table-legend${first ? ' coach' : ''}">${first ? lot1Legend(cracked) : 'SWEEP LIGHT TO INSPECT · TAP ENVELOPE TO ACCUSE'}</div>
    ${round.roundIdx === 1 ? `<div class="table-legend coach hook">YOU PAY THE RUNNER-UP'S BID — SO THE RUNNER-UP'S ENVELOPE IS THE ONE WORTH FORGING.</div>` : ''}
    ${round.roundIdx === 2 ? `<div class="table-legend coach whisper-hint">A SWAPPER'S BID LIES ABOVE WORTH. A ${WHISPER_COST}d WHISPER SHOWS WHAT THEY WROTE.</div>` : ''}
    ${first ? '' : `<div class="table-lower">
      <div class="player-env-sealed${round.playerTampered ? ' spent' : round.roundIdx === 1 ? ' forge-invite' : ''}" id="forge-env" role="button" tabindex="0" data-kbtn="1" aria-label="Forge an envelope — yours or a rival's">${svgEnvelope({ bid: round.playerBid, cracked: ownCracked(), warded: round.playerBribed })}<div class="forge-glow">${round.playerTampered ? ((round.playerForgeTarget || 'player') === 'player' ? 'SWAPPED' : 'FORGED') : 'FORGE'}</div></div>
      <button class="prop clerk-prop${night.clerkAvailable ? '' : ' spent'}" id="clerk" data-drop="clerk" aria-label="${night.clerkAvailable ? 'Pay the clerk 10 ducats to ward your envelope from the audit' : 'Clerk already paid tonight'}">${svgClerkHand()}<span class="prop-price">${night.clerkAvailable ? '10d' : 'SPENT'}</span><span class="prop-sub">ward</span></button>
    </div>`}`;
  dock.innerHTML = '';
  const bell = button('RING THE BELL', 'primary', () => { haptic('medium'); inquisitorDrum(); revealPhase(); });
  bell.innerHTML = `${svgBell()}<span>REVEAL</span>`;
  bell.classList.add('bell-btn');
  dock.append(bell);

  // rival portrait tap → tell tag flash
  document.querySelectorAll('.rival-mask').forEach(m => {
    m.addEventListener('pointerdown', () => {
      const tag = $(`.tell-tag[data-id="${m.dataset.id}"]`);
      tag.classList.remove('pop'); void tag.offsetWidth; tag.classList.add('pop');
      haptic('light');
      candleToRival(m.dataset.id);
      sweepIdx = RIVAL_IDS.indexOf(m.dataset.id);
    });
    m.addEventListener('focus', () => { candleToRival(m.dataset.id); sweepIdx = RIVAL_IDS.indexOf(m.dataset.id); });
  });
  // rival envelope tap → accusation pin
  document.querySelectorAll('.rival-env').forEach(envEl => {
    envEl.addEventListener('pointerdown', () => {
      const id = envEl.dataset.id;
      pinJab(); haptic('medium');
      camera.kick(0.22);
      const i = round.playerAccusations.indexOf(id);
      if (i >= 0) round.playerAccusations.splice(i, 1); else round.playerAccusations.push(id);
      const p = round.perceive[id];
      envEl.innerHTML = svgEnvelope({ cracked: rivalCracked(id, p), dimCrack: !!p.crackSeen && !forgedCrackOn(id) && !first, accused: round.playerAccusations.includes(id) });
      envEl.setAttribute('aria-pressed', String(round.playerAccusations.includes(id)));
      if (first) {
        envEl.classList.toggle('crack-pulse', !!p.crackSeen);
        const leg = $('.table-legend');
        if (leg) leg.textContent = lot1Legend(cracked);
      }
      if (round.playerAccusations.includes(id)) {
        const r = envEl.getBoundingClientRect();
        fx.stampRing(r.x + r.width / 2, r.y + r.height / 2, '#c84a5e');
      }
    });
  });
  // whisper chips
  document.querySelectorAll('.whisper-chip').forEach(w => {
    w.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const id = w.dataset.id;
      if (round.whispers[id]) return;
      if (night.purse < WHISPER_COST) {
        w.classList.add('shake');
        const s = w.querySelector('span'); const t = s.textContent;
        s.textContent = 'SHORT'; setTimeout(() => { s.textContent = t; w.classList.remove('shake'); }, 900);
        return;
      }
      night.purse -= WHISPER_COST; setPurse(night.purse);
      fx.flyCoins(purseRect(), w.getBoundingClientRect(), WHISPER_COST, () => coinClink(1));
      round.whispers[id] = true;
      w.disabled = true; w.classList.add('bought');
      $(`.whisper-tag[data-id="${id}"]`).innerHTML = whisperText(id);
      paperRustle();
    });
  });
  // clerk's gloved hand — one ward per night
  const clerk = $('#clerk');
  if (clerk) clerk.onclick = () => {
    if (!night.clerkAvailable) return;
    if (night.purse < 10) {
      clerk.classList.add('shake');
      const t = clerk.querySelector('.prop-price');
      t.textContent = 'SHORT'; setTimeout(() => { t.textContent = '10d'; clerk.classList.remove('shake'); }, 900);
      return;
    }
    night.purse -= 10; setPurse(night.purse);
    fx.flyCoins(purseRect(), clerk.getBoundingClientRect(), 10, () => coinClink(3));
    night.clerkAvailable = false;
    round.playerBribed = true;
    clerk.classList.add('spent');
    clerk.querySelector('.prop-price').textContent = 'WARDED';
    const fenv = $('#forge-env');
    if (fenv) fenv.innerHTML = svgEnvelope({ bid: round.playerBid, cracked: ownCracked(), warded: true }) + `<div class="forge-glow">${round.playerTampered ? ((round.playerForgeTarget || 'player') === 'player' ? 'SWAPPED' : 'FORGED') : 'FORGE'}</div>`;
  };
  // the forbidden moment — pull an envelope back out, yours or a rival's
  const forgeEnv = $('#forge-env');
  if (forgeEnv) forgeEnv.addEventListener('pointerdown', () => { if (!round.playerTampered) { forgeEnv.classList.remove('forge-invite'); tamperOverlay(); } });
}

function tamperOverlay() {
  tensionSwell();
  heartbeat();
  fx.setTension(1);
  haptic('heavy');
  phase = 'tamper';
  camera.focusEl($('#forge-env'), { zoom: 1.28, tilt: -2.2 });
  forgery = mountForgery({
    host: stage, brain, round, rng, haptic,
    onDone: async (res) => {
      document.querySelectorAll('.forge-station').forEach(o => o.remove());
      forgery = null;
      fx.setTension(0);
      camera.reset(7);
      phase = 'tells';
      if (!res) return;
      paperRustle();
      await playerTamper(round, res.bid, rng, { crackOverride: res.cracked, target: res.target });
      const own = (res.target || 'player') === 'player';
      const fenv = $('#forge-env');
      fenv.innerHTML = svgEnvelope({ bid: own ? res.bid : round.playerBid, cracked: ownCracked(), warded: round.playerBribed }) + `<div class="forge-glow">${own ? 'SWAPPED' : 'FORGED'}</div>`;
      fenv.classList.add('spent');
      if (round.playerCrackVisible) {
        crackSnap();
        const anchor = own ? fenv : $(`.rival-env[data-id="${res.target}"]`);
        if (anchor) {
          if (!own) {
            anchor.innerHTML = svgEnvelope({ cracked: true, accused: round.playerAccusations.includes(res.target) });
          }
          const r = anchor.getBoundingClientRect();
          fx.waxShatter(r.x + r.width / 2, r.y + r.height / 2, 12);
        }
        document.querySelectorAll('.rival-mask').forEach(m => m.classList.add('glint'));
      }
    },
  });
}

// ---------- phase 3: choreographed reveal + settlement ----------
async function revealPhase() {
  phase = 'reveal';
  updateCandles();
  let skip = false;
  mid.innerHTML = rivalsRow({ envelopes: false, static: true });
  baize.innerHTML = `
    <div class="reveal-table" id="reveal-table"></div>
    <div class="settle-slot" id="settle-slot"></div>`;
  dock.innerHTML = '';
  dock.append(button('SKIP', 'ghost small', () => { skip = true; }));
  baize.addEventListener('pointerdown', () => { skip = true; }, { once: true });

  const result = await revealRound(round, rng);
  const table = $('#reveal-table');
  const order = [...OPPONENTS.map(o => o.id), 'player'];
  const envEls = {};
  for (const id of order) {
    const cell = el('div', 'r-env', '');
    cell.dataset.id = id;
    const p = id === 'player' ? null : round.perceive[id];
    cell.innerHTML = svgEnvelope({ cracked: id === 'player' ? ownCracked() : rivalCracked(id, p || {}), accused: id !== 'player' && round.playerAccusations.includes(id), warded: id === 'player' && round.playerBribed, hash: id === 'player' ? '#' + shortHash(round.seals[id].published) : null }) + `<div class="r-env-name">${nameOf(id)}</div>`;
    table.append(cell);
    envEls[id] = cell;
  }

  // sequential openings
  for (const id of order) {
    if (skip) break;
    const cell = envEls[id];
    const bid = result.openings[id].bid;
    const p = id === 'player' ? null : round.perceive[id];
    const accused = id !== 'player' && round.playerAccusations.includes(id);
    camera.focusEl(cell, { zoom: 1.12, speed: 9 });
    paperRustle();
    const r = cell.getBoundingClientRect();
    fx.waxShatter(r.x + r.width / 2, r.y + r.height / 2, 8);
    cell.innerHTML = svgEnvelope({ opened: true, bid, cracked: id === 'player' ? ownCracked() : rivalCracked(id, p || {}), accused, warded: id === 'player' && round.playerBribed }) + `<div class="r-env-name">${nameOf(id)}</div>`;
    await wait(340);
    if (result.voided[id]) {
      voidImpact();
      camera.focusEl(cell, { zoom: 1.24 });
      camera.kick(0.9, 85);
      crackSnap();
      stage.classList.add('shake-stage'); setTimeout(() => stage.classList.remove('shake-stage'), 450);
      const rr = cell.getBoundingClientRect();
      fx.stampRing(rr.x + rr.width / 2, rr.y + rr.height / 2, '#c84a5e');
      fx.waxShatter(rr.x + rr.width / 2, rr.y + rr.height / 2, 14);
      const ev = result.events.find(e => (e.type === 'player-caught' && id === 'player') || (e.type === 'opponent-caught' && e.id === id));
      cell.innerHTML = svgEnvelope({ opened: true, bid, voided: true, accused, warded: id === 'player' && round.playerBribed }) + `<div class="r-env-name">${nameOf(id)}</div>`;
      if (ev && ev.fine) fx.floatText(rr.x + rr.width / 2, rr.y, `-${ev.fine}d`, 'bad');
      if (ev && ev.reward) fx.floatText(rr.x + rr.width / 2, rr.y, `+${ev.reward}d`, 'good');
      if (id === 'player') gasp();
      await wait(320);
    } else if (result.verified[id]) {
      sealHolds();
      const rr = cell.getBoundingClientRect();
      fx.stampRing(rr.x + rr.width / 2, rr.y + rr.height / 2, '#7fd6a0');
      cell.innerHTML = svgEnvelope({ opened: true, bid, verified: true, audited: round.auditHappens && round.auditTarget === id && !accused, accused, warded: id === 'player' && round.playerBribed }) + `<div class="r-env-name">${nameOf(id)}</div>`;
      await wait(260);
    }
  }
  // fast-forward remainder after skip
  if (skip) {
    for (const id of order) {
      const cell = envEls[id];
      const bid = result.openings[id].bid;
      const accused = id !== 'player' && round.playerAccusations.includes(id);
      cell.innerHTML = svgEnvelope({
        opened: true, bid, accused,
        voided: !!result.voided[id],
        verified: !!result.verified[id] && !result.voided[id],
        audited: result.verified[id] && round.auditHappens && round.auditTarget === id && !accused,
        warded: id === 'player' && round.playerBribed,
      }) + `<div class="r-env-name">${nameOf(id)}</div>`;
    }
  }
  if (result.auditDiverted) {
    const r = envEls.player.getBoundingClientRect();
    fx.stampRing(r.x + r.width / 2, r.y + r.height / 2, '#e8bb48');
    envEls.player.insertAdjacentHTML('beforeend', '<div class="divert-badge">CLERK DIVERTED</div>');
  }
  // mark winner + 2nd price
  if (result.winner) {
    const w = envEls[result.winner];
    const bid = result.openings[result.winner].bid;
    w.innerHTML = svgEnvelope({ opened: true, bid, winner: true, voided: !!result.voided[result.winner], verified: !!result.verified[result.winner] && !result.voided[result.winner], accused: result.winner !== 'player' && round.playerAccusations.includes(result.winner), warded: result.winner === 'player' && round.playerBribed }) + `<div class="r-env-name">${nameOf(result.winner)}</div>`;
    w.classList.add('winner-env');
    const rr = w.getBoundingClientRect();
    fx.stampRing(rr.x + rr.width / 2, rr.y + rr.height / 2);
  }
  camera.reset(6);
  const ranked = Object.entries(result.openings).filter(([id]) => !result.voided[id]).sort((a, b) => b[1].bid - a[1].bid);
  if (ranked.length > 1) {
    const second = ranked[1][0];
    envEls[second].classList.add('second-env');
    const bid = result.openings[second].bid;
    envEls[second].insertAdjacentHTML('beforeend', '<div class="second-tag">2ND PRICE</div>');
    if (result.winner) {
      fx.setSecondPriceArc(envEls[second], envEls[result.winner], `${result.price}d`);
      stage.classList.add('has-arc');
    }
  }
  settlePhase(result);
}

function settlePhase(result) {
  const last = roundIdx + 1 >= ROUND_COUNT;
  const wname = result.winner ? nameOf(result.winner) : 'No one';
  const profit = result.winner ? result.trueValue - result.price : 0;
  const hidden = HIDDEN_PROP_REVEAL[round.lot.hidden];
  const fineEv = result.events.find(e => e.type === 'player-caught');
  const catchEv = result.events.find(e => e.type === 'opponent-caught' && e.reward);
  const quipId = result.winner && result.winner !== 'player' ? result.winner : OPPONENTS[roundIdx % 3].id;
  const quipKey = result.winner === 'player' ? 'loses' : result.winner ? 'wins' : 'loses';
  const quip = rng.pick(VOICE[quipId][quipKey] || VOICE[quipId].loses);

  let why = '';
  if (roundIdx === 0) {
    // the first settle plants the forge: your price was a rival's envelope
    if (result.winner === 'player' && result.priceSetter) {
      const poss = result.priceSetter === 'braggart' ? 'Her' : 'His';
      why = `You pay <b>${result.price}d</b> — ${nameOf(result.priceSetter)}'s bid, never your own ${result.openings.player.bid}d. ${poss} envelope set your price. <b>Next lot, it could be yours to rewrite.</b>`;
    } else if (result.winner === 'player') {
      why = `No rival bid stands — you pay your own <b>${result.price}d</b>. <b>Next lot, a rival's envelope is yours to rewrite.</b>`;
    } else if (result.winner && result.priceSetter === 'player') {
      why = `${wname} wins — and pays <b>your</b> bid, ${result.price}d. <b>Next lot, any envelope in the room is yours to rewrite.</b>`;
    } else if (result.winner) {
      why = `${wname} wins and pays ${nameOf(result.priceSetter)}'s bid, <b>${result.price}d</b>. <b>Next lot, a rival's envelope is yours to rewrite.</b>`;
    }
  } else if (result.winner === 'player') {
    why = result.priceSetter
      ? `You pay <b>${result.price}d</b> — ${nameOf(result.priceSetter)}'s bid. Your own ${result.openings.player.bid}d is never charged.`
      : `No rival bid stands — you pay your own <b>${result.price}d</b>.`;
  } else if (result.winner) {
    why = result.priceSetter === 'player'
      ? `${wname} wins — and pays <b>your</b> bid, ${result.price}d.`
      : `${wname} wins and pays ${nameOf(result.priceSetter)}'s bid, <b>${result.price}d</b>.`;
  }
  let coach = '';
  const redHandedEv = result.events.find(e => e.type === 'player-caught' && e.redHanded);
  const framedEv = result.events.find(e => e.type === 'opponent-caught' && e.framed);
  if (redHandedEv) {
    coach = `Caught with the knife in ${nameOf(redHandedEv.target)}'s envelope — your bid is struck. <b class="bad">−${redHandedEv.fine}d</b>.`;
  } else if (framedEv && framedEv.reward) {
    coach = `Seal broken — ${nameOf(framedEv.id)}'s bid is void. <b>+${framedEv.reward}d</b> bounty. The wax proves a swap, never whose hand.`;
  } else if (result.forged && !result.forged.redHanded && !result.voided[result.forged.target]) {
    coach = `Your knife turned ${nameOf(result.forged.target)}'s ${result.forged.original}d into ${result.forged.written}d. Nobody saw.`;
  } else if (catchEv) {
    coach = `Seal broken — ${nameOf(catchEv.id)}'s swapped bid is void. <b>+${catchEv.reward}d</b> bounty.`;
  } else if (framedEv && !framedEv.reward) {
    coach = `The audit found ${nameOf(framedEv.id)}'s seal broken — your handiwork, ${framedEv.id === 'braggart' ? 'her' : 'his'} fine.`;
  } else {
    const missed = OPPONENTS.find(o => round.perceive[o.id] && round.perceive[o.id].crackSeen
      && !round.playerAccusations.includes(o.id) && !result.voided[o.id]);
    if (missed) coach = `${missed.name}'s cracked seal went unchallenged — tap cracked wax to accuse.`;
    else if (roundIdx >= 1 && roundIdx <= 2) {
      const slipped = OPPONENTS.find(o => round.tamperers[o.id] && !result.voided[o.id]);
      if (slipped) coach = `The clerk mutters: ${slipped.name}'s envelope was swapped — unchallenged. A whisper would have shown it.`;
    }
  }

  $('#settle-slot').innerHTML = `
    <div class="settle-card">
      <div class="settle-strip">
        <span class="settle-item">WORTH <b>${result.trueValue}d</b><i>${hidden}</i></span>
        <span class="settle-item">${result.winner === 'player' ? 'YOU PAY' : wname.toUpperCase() + ' PAYS'} <b>${result.price}d</b> (2ND)</span>
        <span class="settle-item ${result.winner !== 'player' ? '' : profit >= 0 ? 'good' : 'bad'}">${result.winner === 'player' ? (profit >= 0 ? 'PROFIT' : 'OVERPAID') : (profit >= 0 ? 'THEIR PROFIT' : 'THEY OVERPAID')} <b>${profit >= 0 ? '+' : '−'}${Math.abs(profit)}d</b></span>
        ${catchEv ? `<span class="settle-item good">CATCH <b>+${catchEv.reward}d</b></span>` : ''}
        ${fineEv ? `<span class="settle-item bad">FINE <b>−${fineEv.fine}d</b></span>` : ''}
      </div>
      <div class="settle-net ${result.playerNet >= 0 ? 'good' : 'bad'}">NET ${result.playerNet >= 0 ? '+' : '−'}${Math.abs(result.playerNet)}d</div>
      ${why ? `<div class="settle-why">${why}</div>` : ''}
      ${coach ? `<div class="settle-coach">${coach}</div>` : `<div class="settle-quip"><i>${quip}</i></div>`}
    </div>`;

  const net = result.playerNet;
  const pr = purseRect();
  const sc = $('#settle-slot').getBoundingClientRect();
  const fromRect = { x: sc.x + sc.width / 2 - 20, y: sc.y + 40, width: 40, height: 30 };
  if (net > 0) {
    winStinger();
    fx.flyCoins(fromRect, pr, Math.min(8, 2 + Math.round(net / 10)), () => coinClink(2));
  } else if (net < 0) {
    loseStinger();
    fx.flyCoins(pr, fromRect, Math.min(8, 2 + Math.round(-net / 10)));
  } else {
    coinClink(1);
  }
  setPurse(night.purse);
  if (net !== 0) fx.floatText(pr.x + pr.width / 2, pr.y - 8, `${net > 0 ? '+' : '−'}${Math.abs(net)}d`, net > 0 ? 'good' : 'bad');

  dock.innerHTML = '';
  dock.append(button(last ? 'DAWN LEDGER' : 'NEXT LOT', 'primary', () => {
    candleSnuff();
    fx.clearSecondPriceArc();
    stage.classList.remove('has-arc');
    camera.reset(8);
    const cd = $('#candelabra').getBoundingClientRect();
    fx.smokePuff(cd.x + cd.width * (1 - (roundIdx + 1.5) / 8), cd.y + 30);
    roundIdx += 1;
    if (last) endscreen(); else startRound();
  }));
}

// ---------- dawn ----------
function endscreen() {
  phase = 'dawn';
  fx.clearSecondPriceArc();
  stage.classList.remove('has-arc');
  stage.classList.add('is-dawn');
  titleBell();
  fx.setDawn(true); fx.setTension(0);
  const dawn = recordDawn(night);
  mid.innerHTML = `<div class="rivals-row dawn-masks">${OPPONENTS.map(o => `<div class="rival-card small"><div class="rival-mask">${svgMask(o.id, { grudge: night.memory[o.id].grudge })}</div></div>`).join('')}</div>`;
  updateCandles();
  $('#lot-badge').textContent = 'DAWN';
  const strip = night.history.map(h => {
    const cls = h.playerCaught ? 'caught' : h.winner === 'player' ? (h.playerNet >= 0 ? 'win' : 'loss') : 'pass';
    return `<div class="pip ${cls}" title="${h.lotName}">${svgLotRelic(h.lotIcon, false)}<span>${h.playerNet >= 0 ? '+' : '−'}${Math.abs(h.playerNet)}</span></div>`;
  }).join('');
  const won = night.history.filter(h => h.winner === 'player').length;
  const caught = night.history.filter(h => h.caughtByPlayer).length;
  const forged = night.history.filter(h => h.playerForged).length;
  const framed = night.history.filter(h => h.playerFramed).length;
  const busted = night.history.filter(h => h.playerCaught).length;
  const beats = [];
  beats.push(caught > 0 ? `Caught ${caught}` : `Won ${won}`);
  if (framed > 0) beats.push(`Framed ${framed}`);
  else if (forged > 0) beats.push(`Forged ${forged}`);
  else beats.push('Clean hands');
  if (busted > 0) beats.push(`Busted ${busted}`);
  beats.push(`Ended ${night.purse}d`);
  const story = beats.join('. ') + '.';
  baize.innerHTML = `
    <div class="dawn-card">
      <div class="dawn-title">THE NIGHT IS DONE</div>
      <div class="dawn-purse"><b id="dawn-num">0</b> DUCATS</div>
      <div class="dawn-story" id="dawn-story">${story}</div>
      ${dawn.isRecord ? '<div class="record-badge">&#9733; NEW RECORD</div>' : ''}
      <div class="dawn-ledger">Night ${dawn.nights} · Best ${dawn.bestPurse}d</div>
      <div class="lot-strip">${strip}</div>
      <div class="dawn-note">Every envelope was SHA-256 sealed at drop.<br/>Tampering never broke the ledger — only the wax.</div>
    </div>`;
  {
    const t0 = performance.now();
    (function roll(now) {
      const k = Math.min(1, (now - t0) / 1200);
      $('#dawn-num').textContent = Math.round(night.purse * k);
      if (k < 1) requestAnimationFrame(roll);
    })(t0);
  }
  coinClink(4);
  dock.innerHTML = '';
  dock.append(button('SEAL THE LEDGER', 'primary', () => {
    if (!gameOverSent) {
      gameOverSent = true;
      try { sdk.singlePlayer.actions.gameOver({ score: Math.max(0, night.purse) }); } catch (e) {}
    }
    dock.append(button('WALK AGAIN', 'ghost', () => resetNight()));
  }));
  try { sdk.onPlay(() => resetNight()); } catch (e) {}
}

function resetNight() {
  const fresh = createNight(seed, { openerIdx: nextOpenerIdx(seed) });
  night.purse = fresh.purse;
  night.openerIdx = fresh.openerIdx;
  night.lots = fresh.lots;
  night.memory = fresh.memory;
  night.clerkAvailable = fresh.clerkAvailable;
  night.history = fresh.history;
  night.log = fresh.log;
  const carried = carriedGrudges();
  for (const id of ['count', 'braggart', 'gobbo']) {
    if (carried[id] > 0) night.memory[id].grudge = carried[id];
  }
  roundIdx = 0;
  gameOverSent = false;
  setPurse(night.purse, false);
  title();
}

// ---------- purse coin-toss: drag a ducat onto a drop target ----------
{
  const purseEl = $('#purse');
  let ghost = null, moved = false;
  purseEl.addEventListener('pointerdown', (e) => {
    moved = false;
    const sx = e.clientX, sy = e.clientY;
    purseEl.setPointerCapture(e.pointerId);
    const onMove = (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 9) {
        moved = true;
        ghost = el('div', 'coin-ghost', '');
        ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
        document.body.append(ghost);
        document.querySelectorAll('[data-drop]').forEach(t => {
          if (!t.disabled && !t.classList.contains('spent') && !t.classList.contains('used') && !t.classList.contains('bought')) t.classList.add('drop-live');
        });
      }
      if (ghost) { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; }
    };
    const onUp = (ev) => {
      purseEl.removeEventListener('pointermove', onMove);
      purseEl.removeEventListener('pointerup', onUp);
      purseEl.removeEventListener('pointercancel', onUp);
      if (ghost) {
        const t = document.elementFromPoint(ev.clientX, ev.clientY);
        const target = t && t.closest('[data-drop]');
        ghost.remove(); ghost = null;
        document.querySelectorAll('[data-drop]').forEach(x => x.classList.remove('drop-live'));
        if (target) {
          coinClink(1); haptic('medium');
          target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
          target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }
      }
    };
    purseEl.addEventListener('pointermove', onMove);
    purseEl.addEventListener('pointerup', onUp);
    purseEl.addEventListener('pointercancel', onUp);
  });
}

// ---------- boot ----------
async function boot() {
  try {
    await Promise.race([sdk.ready(), new Promise(r => setTimeout(r, 1500))]);
  } catch (e) { /* standalone */ }
  title();
}
boot();
