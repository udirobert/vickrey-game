// The night engine — pure logic, no DOM. Testable, seedable, honest.
import { makeRng } from './rng.js';
import { seal, openAndVerify, makeNonce } from './commit.js';
import { OPPONENTS, makeOpponentState, estimateFor, bidFor, tamperDecision, tellsFor, aiAccuses, postureOf } from './opponents.js';
import { LOT_POOL, ROUND_COUNT } from './content.js';

const STARTING_PURSE = 100;
const TAMPER_FINE = 15;
const FALSE_ACCUSATION_FINE = 15;
const CAUGHT_FINE = 20;
const CATCH_REWARD = 15;
const OPENING_MIN_VALUE = 44;
const OPENING = { count: 0.86, braggart: 0.78, gobbo: 0.74 };
const SUBSTITUTE_MULT = 1.5; // a swapped envelope overreaches — that is what gives it away

// Build the whole night deterministically from the seed.
export function createNight(seed, opts = {}) {
  const rng = makeRng(seed);
  const lots = [];
  const pool = [...LOT_POOL];
  for (let i = 0; i < ROUND_COUNT; i++) {
    const idx = Math.floor(rng.next() * pool.length);
    const lot = pool.splice(idx, 1)[0];
    let trueValue = rng.int(24, 78);
    if (i === 0) trueValue = Math.max(OPENING_MIN_VALUE, trueValue); // the opening lot is worth the room's attention
    lots.push({ ...lot, trueValue, round: i });
  }
  // two lots beyond the first are unsounded — the soundings unsure, appraisal wide
  {
    const picks = new Set();
    while (picks.size < 2) picks.add(1 + Math.floor(rng.next() * (ROUND_COUNT - 1)));
    for (const i of picks) lots[i].unsounded = true;
  }
  return {
    seed,
    roundCount: ROUND_COUNT,
    lots,
    purse: STARTING_PURSE,
    openerIdx: typeof opts.openerIdx === 'number' ? ((opts.openerIdx % 3) + 3) % 3 : Math.abs(seed) % 3,
    memory: makeOpponentState(),
    clerkAvailable: true,
    history: [],
    log: [],
  };
}

export function playerEstimate(lot, rng) {
  const scale = lot.unsounded ? 0.26 : 0.10;
  const err = (rng.next() * 2 - 1) * scale * lot.trueValue;
  return Math.max(1, Math.round(lot.trueValue + err));
}

// One round of play. The UI drives this as a state machine;
// each step returns everything the UI needs to render honestly.
export function createRound(night, roundIdx, playRng) {
  const lot = night.lots[roundIdx];
  const rng = makeRng(night.seed * 1000 + roundIdx * 97 + 13);
  const escalation = roundIdx / (night.roundCount - 1);

  // estimates
  const estimates = { player: playerEstimate(lot, rng) };
  for (const o of OPPONENTS) estimates[o.id] = estimateFor(o.id, lot.trueValue, rng, lot.unsounded ? 2.2 : 1);

  // opponent decisions are determined now but hidden — shaped uncertainty
  const oppBids = {};
  const oppNonces = {};
  for (const o of OPPONENTS) {
    oppBids[o.id] = bidFor(o.id, estimates[o.id], lot, rng, night.memory[o.id], roundIdx);
    oppNonces[o.id] = makeNonce(rng);
  }
  const tamperers = {};
  for (const o of OPPONENTS) {
    const behind = night.memory[o.id].behind || false;
    tamperers[o.id] = tamperDecision(o.id, rng, night.memory[o.id], roundIdx, night.roundCount, behind);
  }
  // The opening lot is staged, every night: the room bids cautiously and
  // Il Gobbo swaps his envelope — clumsily, the crack plain to see. One lot
  // teaches both rules of the house. The seals and the wax stay honest.
  if (roundIdx === 0) {
    const anchor = Math.min(lot.trueValue, estimates.player);
    oppBids.count = Math.min(oppBids.count, Math.round(anchor * OPENING.count));
    oppBids.braggart = Math.min(oppBids.braggart, Math.round(anchor * OPENING.braggart));
    oppBids.gobbo = Math.min(oppBids.gobbo, Math.round(anchor * OPENING.gobbo));
    const opener = ['gobbo', 'braggart', 'count'][night.openerIdx % 3];
    tamperers.count = opener === 'count';
    tamperers.braggart = opener === 'braggart';
    tamperers.gobbo = opener === 'gobbo';
  }
  const gobboTampers = tamperers.gobbo;
  // what the player may perceive during tells
  const perceive = {};
  for (const o of OPPONENTS) {
    // posture: what their bid would leak if you watched closely — strong if
    // they bid at/above their own appraisal, weak if they shade it down
    const posture = postureOf(o.id, oppBids[o.id], estimates[o.id], night.memory[o.id], tamperers[o.id]);
    const t = tellsFor(o.id, tamperers[o.id], rng, roundIdx, posture);
    if (roundIdx === 0 && tamperers[o.id]) t.crackSeen = true;
    // the crack sign never lies — if you saw it, it happened. uncertainty lives
    // in what you DIDN'T see: a smooth substitution leaves no sign at all.
    perceive[o.id] = { tells: t.tells, crackSeen: t.crackSeen, realCrack: t.crackSeen, posture, anim: t.anim, cue: t.cue };
  }
  // inquisitorial audit: one random envelope verified each round, escalating
  const auditP = 0.10 + escalation * 0.30;
  const auditHappens = rng.chance(auditP);
  const auditTarget = rng.pick(['player', ...OPPONENTS.map(o => o.id)]);

  return {
    night, roundIdx, lot, rng, escalation,
    estimates, oppBids, oppNonces, gobboTampers, perceive,
    auditHappens, auditTarget, tamperers,
    // filled in as the round plays:
    playerBid: null,
    playerNonce: null,
    playerTampered: false,
    playerCrackVisible: false,
    playerAccusations: [],   // opponent ids the player accuses
    playerBribed: false,     // a coin for the clerk — diverts the random audit only
    whispers: {},            // opponent id -> true once a whisper is bought
    secondAppraisalUsed: false,
    seals: {},               // id -> {published, opening}
  };
}

// Seal everyone's envelopes — real commitments into the lion's mouth.
export async function sealAll(round) {
  const ids = ['player', ...OPPONENTS.map(o => o.id)];
  for (const id of ids) {
    const bid = id === 'player' ? round.playerBid : round.oppBids[id];
    const nonce = id === 'player' ? round.playerNonce : round.oppNonces[id];
    round.seals[id] = await seal(bid, nonce, round.roundIdx, id);
  }
  // substitutions, for whoever dares: contents swapped, published hash unchanged
  for (const o of OPPONENTS) {
    if (round.tamperers[o.id]) {
      const subBid = Math.round(round.oppBids[o.id] * SUBSTITUTE_MULT);
      round.seals[o.id].opening = { bid: subBid, nonce: round.oppNonces[o.id] };
      round.seals[o.id].substituted = true;
    }
  }
  return round;
}

// A mask once caught seals twice: its envelope is beyond the knife for the
// rest of the night. Your own envelope is always within reach.
export function canForge(round, id) {
  return id === 'player' || !(round.night.memory[id].timesCaught > 0);
}

// The player's forbidden moment. The knife opens any envelope in the lion's
// mouth — your own, or a rival's. The house rule makes the runner-up's the one
// worth rewriting: the winner pays what the runner-up wrote.
export async function playerTamper(round, newBid, rng, opts = {}) {
  const target = opts.target && opts.target !== 'player' && canForge(round, opts.target) ? opts.target : 'player';
  round.playerTampered = true;
  round.playerForgeTarget = target;
  round.forgedOriginal = round.seals[target].opening; // what the envelope held before the knife
  const nonce = target === 'player' ? round.playerNonce : round.oppNonces[target];
  round.seals[target].opening = { bid: newBid, nonce };
  round.seals[target].substituted = true;
  // is the crack visible to the room? a skilled forgery can override the roll
  round.playerCrackVisible = typeof opts.crackOverride === 'boolean'
    ? opts.crackOverride
    : rng.chance(0.45 + round.escalation * 0.2);
  return round;
}

// Reveal: open every envelope. Verify only what the social layer checks —
// accusations and the inquisitorial audit. Everything else stands as opened.
export async function revealRound(round, rng) {
  const events = [];
  const openings = {};
  const verified = {};
  const voided = {};
  const fines = { player: 0, count: 0, braggart: 0, gobbo: 0 };

  // accusations against the player
  const aiAccusers = [];
  for (const o of OPPONENTS) {
    if (round.playerTampered && aiAccuses(round.playerCrackVisible, o.id, rng, round.night.memory[o.id])) {
      aiAccusers.push(o.id);
    }
  }

  // seen with the knife in a rival's envelope: the room names you, the clerk
  // restores what the envelope held, and your own bid is struck
  const forgeTarget = round.playerTampered ? (round.playerForgeTarget || 'player') : null;
  const redHanded = !!forgeTarget && forgeTarget !== 'player' && aiAccusers.length > 0;
  if (redHanded) round.seals[forgeTarget].opening = round.forgedOriginal;

  // open all envelopes
  for (const id of ['player', ...OPPONENTS.map(o => o.id)]) {
    openings[id] = round.seals[id].opening;
  }

  // verification pass — only for accused or audited envelopes
  const mustVerify = new Set();
  for (const acc of round.playerAccusations) {
    mustVerify.add(acc);
    round.night.memory[acc].timesAccused += 1;
  }
  if (aiAccusers.length > 0 && !redHanded) mustVerify.add('player');
  if (redHanded) {
    voided.player = true;
    const fine = TAMPER_FINE + Math.round(openings.player.bid * 0.1);
    fines.player += fine;
    events.push({ type: 'player-caught', accusers: aiAccusers, fine, redHanded: true, target: forgeTarget });
  }
  const auditDiverted = round.auditHappens && round.auditTarget === 'player' && round.playerBribed;
  if (round.auditHappens && !auditDiverted) mustVerify.add(round.auditTarget);

  for (const id of mustVerify) {
    const res = await openAndVerify(round.seals[id].published, openings[id], round.roundIdx, id);
    verified[id] = res;
    if (!res.ok) {
      voided[id] = true;
      if (id === 'player') {
        const fine = TAMPER_FINE + Math.round(openings.player.bid * 0.1);
        fines.player += fine;
        events.push({ type: 'player-caught', accusers: aiAccusers, fine });
      } else {
        fines[id] += CAUGHT_FINE;
        const framed = forgeTarget === id; // the wax proves a swap — never whose hand
        if (framed && round.playerAccusations.includes(id)) round.night.memory[id].grudge += 2;
        events.push({ type: 'opponent-caught', id, framed, reward: round.playerAccusations.includes(id) ? CATCH_REWARD : 0 });
        if (round.playerAccusations.includes(id)) fines.player -= CATCH_REWARD; // reward
      }
    } else {
      // verification passed — false accusations cost the accuser
      if (round.playerAccusations.includes(id)) {
        fines.player += FALSE_ACCUSATION_FINE;
        round.night.memory[id].grudge += 1;
        events.push({ type: 'false-accusation', id });
      }
      if (id === 'player' && !redHanded) {
        for (const acc of aiAccusers) {
          fines[acc] += FALSE_ACCUSATION_FINE;
          events.push({ type: 'ai-false-accusation', id: acc });
        }
      }
    }
  }

  // settlement over valid bids
  const valid = {};
  for (const id of Object.keys(openings)) {
    if (!voided[id]) valid[id] = openings[id].bid;
  }
  const ranked = Object.entries(valid).sort((a, b) => b[1] - a[1]);
  let winner = null, price = 0;
  if (ranked.length === 1) {
    winner = ranked[0][0]; price = ranked[0][1];
  } else if (ranked.length > 1) {
    winner = ranked[0][0];
    price = ranked[1][1]; // second price — the vickrey rule
  }

  const result = {
    openings, verified, voided, fines, winner, price,
    priceSetter: ranked.length > 1 ? ranked[1][0] : null,
    forged: forgeTarget && forgeTarget !== 'player'
      ? { target: forgeTarget, original: round.forgedOriginal.bid, written: redHanded ? null : openings[forgeTarget].bid, redHanded }
      : null,
    trueValue: round.lot.trueValue,
    playerProfit: 0,
    auditDiverted: !!(round.auditHappens && round.auditTarget === 'player' && round.playerBribed),
    auditWouldHitPlayer: round.auditHappens && round.auditTarget === 'player',
    events,
  };
  if (winner) {
    const profit = round.lot.trueValue - price;
    result[`${winner}Profit`] = profit;
    if (winner === 'player') result.playerProfit = profit;
  }
  result.playerNet = result.playerProfit - fines.player;
  round.night.purse += result.playerNet;

  round.night.history.push({
    roundIdx: round.roundIdx, lotName: round.lot.name, lotIcon: round.lot.icon,
    winner: result.winner, price: result.price, trueValue: result.trueValue,
    playerNet: result.playerNet, playerCaught: !!result.voided.player,
    opponentCaught: Object.keys(result.voided).some(k => k !== 'player'),
    caughtByPlayer: result.events.some(e => e.type === 'opponent-caught' && e.reward > 0),
    playerForged: !!round.playerTampered,
    playerFramed: result.events.some(e => e.type === 'opponent-caught' && e.framed),
  });

  // memory updates
  for (const ev of events) {
    if (ev.type === 'opponent-caught') {
      round.night.memory[ev.id].fear += 1;
      round.night.memory[ev.id].timesCaught += 1;
    }
  }
  // standing: whoever lost the lot to the player feels behind
  for (const o of ['count', 'braggart', 'gobbo']) {
    if (!round.night.memory[o]) continue;
    round.night.memory[o].behind = result.winner === 'player';
  }
  return result;
}

// the honest path through the market: a second opinion firms the appraisal.
// two independent noisy reads averaged — variance halves, bias doesn't appear.
export function secondAppraisal(lot, firstEst, rng) {
  const scale = lot.unsounded ? 0.26 : 0.10;
  const err = (rng.next() * 2 - 1) * scale * lot.trueValue;
  const second = Math.max(1, Math.round(lot.trueValue + err));
  return Math.max(1, Math.round((firstEst + second) / 2));
}

// a whisper buys a glimpse of the number inside a rival's envelope as it now
// stands (after any substitution) — a five-ducat band, never the exact figure.
export function whisperRead(round, id) {
  const bid = round.seals[id].opening.bid;
  const lo = Math.floor(bid / 5) * 5;
  return { lo, hi: lo + 4 };
}

const WHISPER_COST = 3;
export { STARTING_PURSE, TAMPER_FINE, FALSE_ACCUSATION_FINE, CAUGHT_FINE, CATCH_REWARD, WHISPER_COST };
