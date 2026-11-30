// VICKREY — the wax-forgery skill minigame (Card-Shark style).
// Hold to melt the wax into the golden sweet-spot band while three rival
// gazes sweep the table. Release inside the band unobserved → a pristine
// seal. Overheat, underheat, or get spotted → the wax cracks.
// DOM data attributes expose every variable for deterministic tests.

import { svgEnvelope, svgHeatedKnife } from './illustrations.js';
import { dialTick, waxSizzle, knifeSlide, crackSnap, sealHolds } from './audio.js';
import { OPPONENTS } from './opponents.js';
import { canForge } from './game.js';

const SHORT = { player: 'YOURS', count: 'COUNT', braggart: 'DONNA', gobbo: 'GOBBO' };
const TARGET_IDS = ['player', 'count', 'braggart', 'gobbo'];

const gazeEyeSvg = (id) => `
  <svg viewBox="0 0 40 26" class="gaze-svg" aria-hidden="true">
    <path d="M2,13 Q20,-4 38,13 Q20,30 2,13 Z" fill="#140b07" stroke="#caa044" stroke-width="1.6"/>
    <circle cx="20" cy="13" r="6.5" fill="#e8bb48"/>
    <circle class="gaze-iris" cx="20" cy="13" r="3.4" fill="#2a0f0c"/>
    <line class="gaze-needle" x1="20" y1="13" x2="20" y2="2.5" stroke="#ffb84d" stroke-width="2.2" stroke-linecap="round"/>
    <circle class="gaze-glint" cx="23" cy="10" r="1.4" fill="#fff0c0" opacity=".9"/>
  </svg>`;

export function mountForgery({ host, brain, round, rng, haptic, onDone }) {
  const escalation = round.escalation || 0;
  const bandMin = 0.50 + escalation * 0.04;
  const bandMax = 0.84 - escalation * 0.04;
  const max = Math.round(round.estimates.player * 1.8);

  const ov = document.createElement('div');
  ov.className = 'forge-overlay forge-station';
  ov.dataset.heat = '0';
  ov.dataset.bandMin = bandMin.toFixed(3);
  ov.dataset.bandMax = bandMax.toFixed(3);
  ov.dataset.watched = '0';
  ov.dataset.result = '';
  ov.innerHTML = `
    <div class="forge-card">
      <div class="forge-title">THE FORBIDDEN MOMENT</div>
      <div class="forge-targets">${TARGET_IDS.map(id => {
        const ok = canForge(round, id);
        const short = SHORT[id];
        return `<button class="forge-chip${id === 'player' ? ' on' : ''}" data-id="${id}" aria-pressed="${id === 'player'}"${ok ? '' : ' disabled'}>${ok ? short : short + ' · SEALED TWICE'}</button>`;
      }).join('')}</div>
      <div class="forge-sub" id="forge-sub">Rewrite your own bid.</div>
      <div class="gaze-row">${OPPONENTS.map(o => `
        <div class="gaze-eye" data-id="${o.id}">${gazeEyeSvg(o.id)}<span class="gaze-name">${{ count: 'COUNT', braggart: 'DONNA', gobbo: 'GOBBO' }[o.id]}</span><span class="gaze-warn">WATCHING!</span>
        </div>`).join('')}
      </div>
      <div class="forge-env-big" id="forge-env-big">${svgEnvelope({ bid: round.playerBid })}</div>
      <div class="forge-dial-row">
        <div class="bid-dial forge-dial">
          <button class="dial-btn" data-d="-5">&#8722;5</button>
          <button class="dial-btn" data-d="-1">&#8722;1</button>
          <div class="dial-track" id="forge-track"><div class="dial-fill" id="forge-fill"></div><div class="dial-knob" id="forge-knob"></div></div>
          <button class="dial-btn" data-d="1">+1</button>
          <button class="dial-btn" data-d="5">+5</button>
        </div>
        <div class="forge-num" id="forge-num">${round.playerBid}d</div>
      </div>
      <div class="wax-station">
        <div class="wax-seal-big" id="wax-seal"><div class="knife-slot" id="knife-slot">${svgHeatedKnife()}</div></div>
        <div class="heat-gauge" id="heat-gauge">
          <div class="sweet-band" style="left:${bandMin * 100}%;width:${(bandMax - bandMin) * 100}%"></div>
          <div class="heat-fill" id="heat-fill"></div>
        </div>
      </div>
      <button class="melt-btn" id="melt-btn">HOLD TO MELT WAX</button>
      <div class="forge-verdict" id="forge-verdict"></div>
      <div class="forge-actions"></div>
    </div>`;
  host.append(ov);

  let bid = round.playerBid;
  let heat = 0;
  let holding = false;
  let holdTime = 0;
  let spotted = false;
  let sizzleT = 0;
  let done = false;

  const track = ov.querySelector('#forge-track');
  const knob = ov.querySelector('#forge-knob');
  const fill = ov.querySelector('#forge-fill');
  const numEl = ov.querySelector('#forge-num');
  const heatFill = ov.querySelector('#heat-fill');
  const knife = ov.querySelector('#knife-slot');
  const sealEl = ov.querySelector('#wax-seal');
  const meltBtn = ov.querySelector('#melt-btn');
  const verdict = ov.querySelector('#forge-verdict');
  const envBig = ov.querySelector('#forge-env-big');
  const sub = ov.querySelector('#forge-sub');

  let target = 'player';
  let targetLocked = false;
  const startBid = (id) => id === 'player' ? round.playerBid : Math.max(1, Math.round(round.estimates.player * 0.5));
  const nameOf = (id) => id === 'player' ? 'your' : OPPONENTS.find(o => o.id === id).name;
  function setTarget(id) {
    if (targetLocked || !canForge(round, id)) return;
    target = id;
    ov.querySelectorAll('.forge-chip').forEach(c => {
      const on = c.dataset.id === id;
      c.classList.toggle('on', on);
      c.setAttribute('aria-pressed', String(on));
    });
    sub.textContent = id === 'player'
      ? 'Rewrite your own bid.'
      : `Rewrite ${nameOf(id)}'s bid — the winner pays the runner-up's number.`;
    envBig.innerHTML = svgEnvelope(id === 'player' ? { bid: round.playerBid } : { bid: '?' });
    setBid(startBid(id));
  }
  ov.querySelectorAll('.forge-chip').forEach(c => c.addEventListener('click', () => setTarget(c.dataset.id)));
  function cycleTarget(dir) {
    if (targetLocked) return;
    const enabled = TARGET_IDS.filter(id => canForge(round, id));
    const i = enabled.indexOf(target);
    setTarget(enabled[(i + dir + enabled.length) % enabled.length]);
  }

  function setBid(v) {
    bid = Math.max(1, Math.min(max, Math.round(v)));
    numEl.textContent = (target === 'player' ? '' : '→ ') + bid + 'd';
    const ratio = (bid - 1) / (max - 1);
    knob.style.left = `calc(${(ratio * 100).toFixed(1)}% - 9px)`;
    fill.style.width = `${(ratio * 100).toFixed(1)}%`;
    dialTick(ratio);
  }
  setBid(startBid('player'));
  track.addEventListener('pointerdown', (e) => {
    track.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const r = track.getBoundingClientRect();
      setBid(1 + Math.max(0, Math.min(1, (ev.clientX - r.x) / r.width)) * (max - 1));
    };
    move(e);
    track.onpointermove = move;
    track.onpointerup = () => { track.onpointermove = null; };
  });
  ov.querySelectorAll('.dial-btn').forEach(b => {
    b.addEventListener('click', () => setBid(bid + parseInt(b.dataset.d, 10)));
  });

  function press(e) {
    if (done || holding) return;
    holding = true;
    targetLocked = true;
    ov.querySelectorAll('.forge-chip').forEach(c => { if (c.dataset.id !== target) c.disabled = true; });
    holdTime = 0;
    spotted = false;
    meltBtn.classList.add('holding');
    knifeSlide();
    if (haptic) haptic('medium');
    if (e && e.pointerId != null) { try { meltBtn.setPointerCapture(e.pointerId); } catch (err) {} }
  }
  function release() {
    if (done || !holding) return;
    holding = false;
    meltBtn.classList.remove('holding');
    const inBand = heat >= bandMin && heat <= bandMax;
    finish(inBand && !spotted ? 'smooth' : 'cracked',
      spotted ? 'spotted' : heat < bandMin ? 'cold' : 'burnt');
  }
  meltBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  meltBtn.addEventListener('pointerdown', press);
  meltBtn.addEventListener('pointerup', release);
  meltBtn.addEventListener('pointercancel', release);
  const keyDown = (e) => {
    if (e.code === 'Space' && !e.repeat) { e.preventDefault(); press(); }
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
      const d = (e.shiftKey ? 5 : 1) * (e.code === 'ArrowLeft' ? -1 : 1);
      setBid(bid + d);
    } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      e.preventDefault();
      cycleTarget(e.code === 'ArrowDown' ? 1 : -1);
    } else if (e.code === 'Escape') {
      e.preventDefault();
      back.click();
    }
  };
  const keyUp = (e) => { if (e.code === 'Space') { e.preventDefault(); release(); } };
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);

  function finish(result, reason) {
    if (done) return;
    done = true;
    holding = false;
    ov.dataset.result = result;
    const smooth = result === 'smooth';
    if (smooth) sealHolds(); else crackSnap();
    verdict.className = 'forge-verdict show ' + (smooth ? 'good' : 'bad');
    verdict.textContent = smooth
      ? (target === 'player' ? 'SMOOTH — PRISTINE SEAL' : `PRISTINE — IT READ ${round.seals[target].opening.bid}d. NOW ${bid}d.`)
      : reason === 'spotted' ? 'CRACKED — SPOTTED!' : reason === 'burnt' ? 'CRACKED — WAX SPLIT' : 'CRACKED — TOO COLD';
    if (haptic) haptic(smooth ? 'light' : 'heavy');
    setTimeout(() => {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      onDone({ bid, cracked: !smooth, reason, target });
    }, 950);
  }

  meltBtn.focus({ preventScroll: true });
  const back = document.createElement('button');
  back.className = 'btn ghost small';
  back.textContent = 'STEP BACK';
  back.onclick = () => {
    if (done) return;
    done = true;
    window.removeEventListener('keydown', keyDown);
    window.removeEventListener('keyup', keyUp);
    onDone(null);
  };
  ov.querySelector('.forge-actions').append(back);

  return {
    step(dt) {
      // live gaze needles on the indicator strip
      for (const o of OPPONENTS) {
        const a = brain.getAgent(o.id);
        const ge = ov.querySelector(`.gaze-eye[data-id="${o.id}"]`);
        if (!ge || !a) continue;
        ge.querySelector('.gaze-needle').setAttribute('transform', `rotate(${(a.gazeAngle * 55).toFixed(1)} 20 13)`);
        ge.classList.toggle('watching', a.watchingCenter);
      }
      ov.dataset.watched = brain.anyWatchingPlayer() ? '1' : '0';
      if (done) return;
      if (holding) {
        holdTime += dt;
        heat = Math.min(1, heat + dt * 0.62);
        sizzleT -= dt;
        if (sizzleT <= 0) { waxSizzle(heat); sizzleT = 0.14; }
        // 120ms grace so edge-frame gaze transitions feel fair
        if (brain.anyWatchingPlayer() && holdTime > 0.12 && !spotted) {
          spotted = true;
          ov.classList.add('spotted-flash');
          setTimeout(() => ov.classList.remove('spotted-flash'), 500);
        }
        const inBand = heat >= bandMin && heat <= bandMax;
        meltBtn.classList.toggle('ready', inBand);
        meltBtn.textContent = inBand ? 'RELEASE NOW!' : heat > bandMax ? 'BURNING!' : 'MELTING…';
        if (heat >= 1) { release(); return; }
      } else {
        heat = Math.max(0, heat - dt * 0.5);
        meltBtn.classList.remove('ready');
        meltBtn.textContent = 'HOLD TO MELT WAX';
      }
      ov.dataset.heat = heat.toFixed(3);
      heatFill.style.width = `${(heat * 100).toFixed(1)}%`;
      heatFill.classList.toggle('in-band', heat >= bandMin && heat <= bandMax);
      knife.style.transform = `translateX(${(heat * 34).toFixed(1)}%)`;
      sealEl.classList.toggle('molten', heat > bandMin);
    },
    destroy() {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      ov.remove();
    },
  };
}
