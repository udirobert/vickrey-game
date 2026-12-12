// The sealing choreography: motion that communicates state, never decoration
// for its own sake. Paper practice folds a readable number; the Perfect Seal
// watches the number become ciphertext. The wax press coincides with signing;
// the envelope only travels to the table after confirmation.
//
// Honesty rule: nothing in this module claims a state the chain or the game
// logic has not yet reached. Callers advance the ritual in step with the real
// async work.

const GLYPHS = 'ΞΨΩΦΔΛΣ∴◆◇╳⌁⊹×+';

import { playSfx } from './audio.js';

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function randomGlyphs(n) {
  let out = '';
  for (let i = 0; i < n; i += 1) out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
  return out;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function seatTarget() {
  const el = document.querySelector('.seat-place.is-user') || document.querySelector('.seat-3');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, width: r.width };
}

function makeOverlay(classes) {
  const overlay = document.createElement('div');
  overlay.className = `seal-ritual ${classes}`;
  overlay.setAttribute('aria-hidden', 'true');
  document.body.appendChild(overlay);
  return overlay;
}

/* ---------- the seal ritual ---------- */

function envelopeHtml({ cipherMode, waxed }) {
  return `
    <div class="ritual-envelope ${cipherMode ? 'is-cipher' : 'is-paper'}">
      <span class="envelope-flap" aria-hidden="true"></span>
      ${cipherMode ? '<span class="cipher-strip" aria-hidden="true"><span>························</span></span>' : ''}
      <span class="wax-seal ${waxed ? 'is-waxed' : ''}" aria-hidden="true"><i>V</i></span>
    </div>
  `;
}

/**
 * Practice/paper seal: the written number folds, the wax drops, the envelope
 * flies to the player's seat. Resolves when the table is ready to re-render.
 */
export async function playPaperSealRitual(amount) {
  if (reducedMotion()) { await wait(280); return; }
  const target = seatTarget();
  const overlay = makeOverlay('ritual-seal is-paper');
  overlay.innerHTML = `
    <div class="ritual-stage">
      <div class="ritual-paper">
        <span class="ritual-bid">${amount}<small>d</small></span>
        <span class="ritual-paper-lines"></span>
      </div>
      ${envelopeHtml({ cipherMode: false, waxed: true })}
      <div class="ritual-caption">the paper folds · the wax closes it</div>
    </div>
  `;
  let skipped = false;
  overlay.addEventListener('click', () => { skipped = true; });
  const pause = (ms) => wait(skipped ? 40 : ms);
  await pause(60);
  overlay.classList.add('is-live'); // paper rises
  await pause(560);
  overlay.classList.add('is-folded'); // paper collapses into the envelope
  playSfx('paper-fold', { volume: 0.8 });
  await pause(480);
  overlay.classList.add('is-waxed'); // the stamp drops
  playSfx('wax-press', { volume: 1.0 });
  await pause(560);
  if (target) {
    const env = overlay.querySelector('.ritual-envelope');
    const r = env.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    env.style.setProperty('--fly-x', `${target.x - cx}px`);
    env.style.setProperty('--fly-y', `${target.y - cy}px`);
  }
  overlay.classList.add('is-flown'); // travel to the player's seat, fade
  playSfx('envelope-flutter', { volume: 0.7 });
  await pause(700);
  overlay.remove();
}

/**
 * Onchain encryption step: the number scrambles into cipher glyphs while the
 * real encryption runs. Returns controls: finish() folds and releases.
 */
export function startCipherRitual(amount) {
  if (reducedMotion()) return { finish: async () => { await wait(200); } };
  const overlay = makeOverlay('ritual-seal is-cipher');
  overlay.innerHTML = `
    <div class="ritual-stage">
      <div class="ritual-paper">
        <span class="ritual-bid"><b>${amount}</b><small>d</small></span>
        <span class="ritual-paper-lines"></span>
      </div>
      ${envelopeHtml({ cipherMode: true, waxed: false })}
      <div class="ritual-caption">the number becomes cipher — plaintext never leaves this browser</div>
    </div>
  `;
  const bidEl = overlay.querySelector('.ritual-bid b');
  let scrambling = true;
  const scramble = async () => {
    await wait(700);
    while (scrambling) {
      bidEl.textContent = randomGlyphs(Math.min(3, String(amount).length + 1));
      await wait(70);
    }
  };
  requestAnimationFrame(() => overlay.classList.add('is-live'));
  const scrambleDone = scramble();
  return {
    finish: async () => {
      scrambling = false;
      await scrambleDone;
      bidEl.textContent = randomGlyphs(4);
      overlay.classList.add('is-folded');
      playSfx('paper-fold', { volume: 0.55 });
      await wait(520);
      overlay.classList.add('is-gone');
      await wait(360);
      overlay.remove();
    },
  };
}

/**
 * Onchain submission step: the folded envelope waits for the wallet.
 * signed() drops the wax; confirmed() flies the envelope to the seat.
 */
export function startWaxRitual() {
  if (reducedMotion()) {
    return { signed: () => {}, confirmed: async () => { await wait(200); }, abort: () => {} };
  }
  const overlay = makeOverlay('ritual-seal is-waxing');
  overlay.innerHTML = `
    <div class="ritual-stage is-pre-folded">
      ${envelopeHtml({ cipherMode: true, waxed: false })}
      <div class="ritual-caption">the seal waits for your wallet</div>
    </div>
  `;
  const env = overlay.querySelector('.ritual-envelope');
  const wax = overlay.querySelector('.wax-seal');
  wax.classList.add('is-pendant');
  requestAnimationFrame(() => overlay.classList.add('is-live', 'is-folded'));
  return {
    signed: () => {
      overlay.classList.add('is-waxed');
      playSfx('wax-press', { volume: 1.0 });
    },
    confirmed: async () => {
      const target = seatTarget();
      if (target) {
        const r = env.getBoundingClientRect();
        env.style.setProperty('--fly-x', `${target.x - (r.left + r.width / 2)}px`);
        env.style.setProperty('--fly-y', `${target.y - (r.top + r.height / 2)}px`);
      }
      overlay.classList.add('is-flown');
      playSfx('envelope-flutter', { volume: 0.7 });
      await wait(720);
      overlay.remove();
    },
    abort: () => overlay.remove(),
  };
}

/* ---------- the opening ritual ---------- */

function openingEnvelopeHtml(index, { paperMode, winnerIndex, names }) {
  const isWinner = index === winnerIndex;
  const opens = paperMode || isWinner;
  return `
    <div class="opening-envelope ${opens ? 'will-open' : 'stays-sealed'} ${isWinner ? 'is-winner' : ''}" data-seat="${index}">
      <div class="ritual-envelope is-paper">
        <span class="envelope-flap" aria-hidden="true"></span>
        <span class="wax-seal is-waxed" aria-hidden="true"><i>V</i></span>
      </div>
      <span class="opening-name">${names[index] || `Seat ${index + 1}`}</span>
    </div>
  `;
}

/**
 * Breaking the seals. Paper practice opens every envelope and every number
 * rises out. The Perfect Seal cracks only the winner's wax — the losing
 * envelopes never open, because cryptographically they cannot.
 */
export async function playOpeningRitual({ practice, bids, winnerIndex, secondPrice, names, onPriced }) {
  if (reducedMotion()) { await wait(280); return; }
  const overlay = makeOverlay(`ritual-opening ${practice ? 'is-paper' : 'is-perfect'}`);
  const seats = [0, 1, 2, 3];
  overlay.innerHTML = `
    <div class="opening-row">
      ${seats.map((i) => openingEnvelopeHtml(i, { paperMode: practice, winnerIndex, names })).join('')}
    </div>
    <div class="opening-price" aria-hidden="true"><span>the price</span><strong>${secondPrice}d</strong></div>
    <div class="ritual-caption">${practice ? 'paper opens every envelope' : 'only the winner’s seal may break'}</div>
  `;
  let skipped = false;
  overlay.addEventListener('click', () => { skipped = true; });
  const pause = (ms) => wait(skipped ? 40 : ms);
  await pause(80);
  overlay.classList.add('is-live');
  await pause(640);

  // Crack and reveal cascade seat by seat: paper opens all four in quick
  // succession; the Perfect Seal opens only the winner's. The loser wax of
  // a perfect seal never breaks because cryptographically it cannot.
  const order = practice
    ? [winnerIndex, ...seats.filter((seat) => seat !== winnerIndex)]
    : [winnerIndex];
  for (const seat of order) {
    const env = overlay.querySelector(`[data-seat="${seat}"]`);
    if (!env) continue;
    env.classList.add('is-cracked');
    playSfx('wax-crack', { volume: seat === winnerIndex ? 2.0 : 0.9 });
    await pause(practice ? 200 : 520);
    const amount = practice ? bids?.[seat] : null;
    const reveal = document.createElement('span');
    reveal.className = 'opening-bid';
    reveal.textContent = practice ? `${amount ?? '?'}d` : (names[seat] || `Seat ${seat + 1}`);
    env.appendChild(reveal);
    requestAnimationFrame(() => reveal.classList.add('is-up'));
    await pause(practice ? 150 : 420);
  }

  await pause(320);
  overlay.classList.add('is-priced'); // the second price materializes
  const winnerEnv = overlay.querySelector(`[data-seat="${winnerIndex}"]`);
  if (winnerEnv) winnerEnv.classList.add('is-champion');
  if (onPriced) onPriced();
  await pause(950);
  overlay.classList.add('is-gone');
  await pause(360);
  overlay.remove();
}

/**
 * The player-driven opening. Paper waits for your hand: each envelope cracks
 * only when you choose it, in the order you choose. The drama of which to
 * open first — your own, the fanatic's, the knife's — is the game's climax,
 * and the player should perform it, not watch it.
 * seats: [{ name, bid, voided }]. Resolves after the price materializes.
 */
export async function playOpeningRitualInteractive({ seats, winnerIndex, secondPrice, onPriced }) {
  if (reducedMotion()) {
    if (onPriced) onPriced();
    await wait(280);
    return;
  }
  const overlay = makeOverlay('ritual-opening is-paper is-interactive');
  overlay.innerHTML = `
    <div class="opening-row">
      ${seats.map((seat, index) => `
        <div class="opening-envelope will-open is-awaiting" data-seat="${index}" role="button" tabindex="0" aria-label="Open ${seat.name}'s envelope">
          <div class="ritual-envelope is-paper">
            <span class="envelope-flap" aria-hidden="true"></span>
            <span class="wax-seal is-waxed" aria-hidden="true"><i>V</i></span>
          </div>
          <span class="opening-name">${seat.name}</span>
          <span class="opening-hint">crack it</span>
        </div>
      `).join('')}
    </div>
    <div class="opening-price" aria-hidden="true"><span>the price</span><strong>${secondPrice}d</strong></div>
    <div class="ritual-caption">the envelopes wait for your hand — open them in any order</div>
    <button class="opening-all" type="button">or open them all at once</button>
  `;

  const openedSet = new Set();
  let finished = false;

  const openSeat = async (index) => {
    if (openedSet.has(index) || finished) return;
    openedSet.add(index);
    const env = overlay.querySelector(`[data-seat="${index}"]`);
    if (!env) return;
    env.classList.remove('is-awaiting');
    env.classList.add('is-cracked');
    playSfx('wax-crack', { volume: index === 3 ? 1.6 : 1.0 });
    await wait(240);
    const seat = seats[index];
    const reveal = document.createElement('span');
    reveal.className = `opening-bid ${seat.voided ? 'is-void' : ''}`;
    reveal.innerHTML = seat.voided ? `<s>${seat.bid}d</s><em>void</em>` : `${seat.bid}d`;
    env.appendChild(reveal);
    requestAnimationFrame(() => reveal.classList.add('is-up'));
    env.classList.add('is-opened');
    if (openedSet.size === seats.length) finish();
  };

  const finish = async () => {
    if (finished) return;
    finished = true;
    await wait(650);
    overlay.classList.add('is-priced');
    const winnerEnv = overlay.querySelector(`[data-seat="${winnerIndex}"]`);
    if (winnerEnv) winnerEnv.classList.add('is-champion');
    if (onPriced) onPriced();
    await wait(1600);
    overlay.classList.add('is-gone');
    await wait(360);
    overlay.remove();
  };

  overlay.addEventListener('click', (event) => {
    const allBtn = event.target.closest('.opening-all');
    if (allBtn) {
      seats.forEach((_, index) => { if (!openedSet.has(index)) openSeat(index); });
      return;
    }
    const envEl = event.target.closest('.opening-envelope');
    if (envEl) openSeat(Number(envEl.dataset.seat));
  });
  overlay.addEventListener('keydown', (event) => {
    const envEl = event.target.closest('.opening-envelope');
    if (envEl && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      openSeat(Number(envEl.dataset.seat));
    }
  });

  await wait(120);
  overlay.classList.add('is-live');
}

/**
 * The Perfect Seal opening — interactive inversion of paper. Every envelope
 * invites your hand, but only the winner's wax may break. Choose a loser and
 * the seal refuses: a dull resistance, no crack, no number. The player does
 * not hear that losing bids are undecryptable — they try, themselves, and
 * fail. The mathematics is the bouncer.
 * seats: [{ name }]. loserAttempts counted for flavor; resolves after the price.
 */
export async function playPerfectOpeningInteractive({ seats, winnerIndex, secondPrice, onPriced }) {
  if (reducedMotion()) {
    if (onPriced) onPriced();
    await wait(280);
    return;
  }
  const overlay = makeOverlay('ritual-opening is-perfect is-interactive');
  overlay.innerHTML = `
    <div class="opening-row">
      ${seats.map((seat, index) => `
        <div class="opening-envelope perfect is-awaiting" data-seat="${index}" role="button" tabindex="0" aria-label="Try ${seat.name}'s seal">
          <div class="ritual-envelope is-cipher">
            <span class="envelope-flap" aria-hidden="true"></span>
            <span class="cipher-strip" aria-hidden="true"><span>························</span></span>
            <span class="wax-seal is-waxed" aria-hidden="true"><i>V</i></span>
          </div>
          <span class="opening-name">${seat.name}</span>
          <span class="opening-hint">try the seal</span>
        </div>
      `).join('')}
    </div>
    <div class="opening-price" aria-hidden="true"><span>the price</span><strong>${secondPrice}d</strong></div>
    <div class="ritual-caption">only one seal in this room can open — find it, if you like</div>
    <div class="opening-refusal" aria-live="polite"></div>
  `;

  let winnerOpened = false;
  let finished = false;
  const loserLines = [
    'the wax does not yield. it is not wax — it is arithmetic.',
    'nothing. the number inside is not hidden. it is uncomputable.',
    'the seal holds. there is no clerk for this envelope, anywhere.',
  ];
  let refusalIdx = 0;

  const refuse = async (env) => {
    if (env.classList.contains('is-refusing')) return;
    env.classList.add('is-refusing');
    playSfx('wax-press', { volume: 0.5, rate: 0.72 });
    const note = overlay.querySelector('.opening-refusal');
    if (note) {
      note.textContent = loserLines[refusalIdx % loserLines.length];
      refusalIdx += 1;
      note.classList.add('is-showing');
    }
    await wait(650);
    env.classList.remove('is-refusing');
  };

  const finish = async () => {
    if (finished) return;
    finished = true;
    await wait(650);
    overlay.classList.add('is-priced');
    const winnerEnv = overlay.querySelector(`[data-seat="${winnerIndex}"]`);
    if (winnerEnv) winnerEnv.classList.add('is-champion');
    if (onPriced) onPriced();
    await wait(1700);
    overlay.classList.add('is-gone');
    await wait(360);
    overlay.remove();
  };

  const trySeat = async (index) => {
    if (finished) return;
    const env = overlay.querySelector(`[data-seat="${index}"]`);
    if (!env) return;
    if (index !== winnerIndex) {
      refuse(env);
      return;
    }
    if (winnerOpened) return;
    winnerOpened = true;
    env.classList.remove('is-awaiting');
    env.classList.add('is-cracked');
    playSfx('wax-crack', { volume: 2.0 });
    await wait(420);
    const reveal = document.createElement('span');
    reveal.className = 'opening-bid';
    reveal.textContent = seats[index].name;
    env.appendChild(reveal);
    requestAnimationFrame(() => reveal.classList.add('is-up'));
    env.classList.add('is-opened');
    finish();
  };

  overlay.addEventListener('click', (event) => {
    const envEl = event.target.closest('.opening-envelope');
    if (envEl) trySeat(Number(envEl.dataset.seat));
  });
  overlay.addEventListener('keydown', (event) => {
    const envEl = event.target.closest('.opening-envelope');
    if (envEl && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      trySeat(Number(envEl.dataset.seat));
    }
  });

  await wait(120);
  overlay.classList.add('is-live');
}
