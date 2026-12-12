// The practice evening's hidden machinery — ported from the original paper
// table (src/opponents.js, src/game.js). Opponents are hypotheses the player
// learns: how each values lots, how behavior leaks the envelope, who cheats,
// who remembers. Pure logic, no DOM — the wiring lives in main.js.

export const RIVALS = [
  {
    id: 'count',
    strongTells: [
      'He unfolds and refolds his cuff exactly once — settled, certain.',
      'He meets your eyes through the white mask: measuring.',
    ],
    weakTells: [
      'He fingers the wax of his own envelope, unsatisfied.',
      'He glances at the lot a second time, then away.',
    ],
    baseTells: ['He adjusts his cuff exactly twice.', 'He never looks at the crowd.'],
    visual: { strong: 'cuff-steady', weak: 'wax-worry' },
    readbackStrong: 'his cuff was settled — the arithmetic pleased him',
    readbackWeak: 'he worried at his wax — the arithmetic did not',
  },
  {
    id: 'donna',
    strongTells: [
      'She fans herself fast — the fan never lies about wanting.',
      'She leans forward over the table, hungry.',
      'Her nails drum the wood, impatient to win.',
    ],
    weakTells: [
      'She fans herself slow, barely interested.',
      'She examines her nails while the lot is shown.',
      'She sighs at the lot like a creditor.',
    ],
    baseTells: ['She laughs at cheap lots.'],
    visual: { strong: 'fan-fast', weak: 'fan-slow' },
    readbackStrong: 'the fan never lied — she wanted it',
    readbackWeak: 'the fan never lied — she did not',
  },
  {
    id: 'gobbo',
    strongTells: [
      'He watches the clerk’s box, not the lot — and smiles at it.',
      'He drifts toward the box with purpose.',
    ],
    weakTells: [
      'He keeps his distance from the clerk’s box tonight.',
      'He watches the lot, for once, like an honest man.',
    ],
    baseTells: ['He smiles when envelopes drop.'],
    visual: { strong: 'box-lean', weak: 'hood-recoil' },
    readbackStrong: 'he never took his eyes off the box',
    readbackWeak: 'he watched the lot like an honest man',
  },
];

export function makeMemory() {
  return {
    count: { grudge: 0, fear: 0, timesAccused: 0, timesCaught: 0 },
    donna: { grudge: 0, fear: 0, timesAccused: 0, timesCaught: 0 },
    gobbo: { grudge: 0, fear: 0, timesAccused: 0, timesCaught: 0 },
  };
}

function estimateFor(id, trueValue, rng) {
  const noiseScale = id === 'count' ? 0.06 : id === 'donna' ? 0.12 : 0.10;
  const err = (rng() * 2 - 1) * noiseScale * trueValue;
  return Math.max(1, Math.round(trueValue + err));
}

// Honest-bid habits as a fraction of the bidder's own appraisal. The room
// shades below worth, so a cleanly won lot leaves a margin — and Donna's
// hunger is the readable exception.
const BID = {
  count: [0.86, 0.95],
  donna: [0.72, 0.90],
  donnaHungry: [1.12, 1.40],
  gobbo: [0.74, 0.88],
  gobboFear: [0.84, 0.94],
};

export const SUBSTITUTE_MULT = 1.35;
export const TAMPER = { base: 0.38, ramp: 0.40, fear: 0.20, accused: 0.05, crackBase: 0.58, crackRamp: 0.05 };
export const FINES = { caught: 12, falseAccusation: 8, catchReward: 10, redHandedBase: 14 };
const OPENING = { count: 0.80, donna: 0.86, gobbo: 0.62 };

function bidFor(id, est, hungry, rng, mem) {
  if (id === 'count') return Math.max(1, Math.round(est * (BID.count[0] + rng() * (BID.count[1] - BID.count[0]))));
  if (id === 'donna') {
    const r = hungry ? BID.donnaHungry : BID.donna;
    return Math.max(1, Math.round(est * (r[0] + rng() * (r[1] - r[0]))));
  }
  const r = mem.fear > 0 ? BID.gobboFear : BID.gobbo;
  return Math.max(1, Math.round(est * (r[0] + rng() * (r[1] - r[0]))));
}

function tamperDecision(id, rng, mem, roundIdx, totalRounds, behind) {
  const escalation = roundIdx / totalRounds;
  if (id === 'donna') {
    if (roundIdx < totalRounds - 1 || mem.timesCaught > 0) return false;
    return rng() < (behind ? 0.4 : 0.08);
  }
  if (id !== 'gobbo') return false;
  let p = TAMPER.base + escalation * TAMPER.ramp;
  p *= Math.max(0.2, 1 - mem.fear * TAMPER.fear - (mem.timesAccused || 0) * TAMPER.accused);
  if ((mem.timesAccused || 0) >= 3) p *= 0.6;
  return rng() < p;
}

function postureOf(id, bid, est, tampered) {
  if (tampered) return 'strong';
  if (id === 'donna') return bid >= est ? 'strong' : 'weak';
  const r = BID[id] || BID.gobbo;
  const q = id === 'count' ? 0.5 : 0.9;
  return bid >= est * (r[0] + (r[1] - r[0]) * q) ? 'strong' : 'weak';
}

function tellsFor(id, didTamper, rng, roundIdx, posture) {
  const rival = RIVALS.find((o) => o.id === id);
  const tells = [];
  const n = roundIdx < 2 ? 2 : 1;
  const posturePool = posture === 'strong' ? rival.strongTells : rival.weakTells;
  tells.push(posturePool[Math.floor(rng() * posturePool.length)]);
  const pool = [...rival.baseTells];
  while (tells.length < n && pool.length) {
    const idx = Math.floor(rng() * pool.length);
    tells.push(pool.splice(idx, 1)[0]);
  }
  const crackSeen = didTamper && rng() < (TAMPER.crackBase + roundIdx * TAMPER.crackRamp);
  return { crackSeen, tells, anim: rival.visual[posture], posture };
}

/**
 * Deal one practice round: hidden bids, readable postures, tamper decisions.
 * rng: () => 0..1. prestige: does this lot inflame Donna? roundIdx 0..2.
 * Round zero is staged gentle, as in the paper original — the room bids soft
 * and exactly one rival (rotating) tampers clumsily, crack plain to see:
 * one lot teaches both rules of the house.
 */
export function dealRound({ estimate, prestige, roundIdx, memory, rng }) {
  const trueValue = Number(estimate || 40);
  const totalRounds = 3;
  const estimates = {};
  const bids = {};
  const behind = memory.donna.behind || false;
  const donnaHungry = !!prestige && rng() < 0.75;

  for (const o of RIVALS) estimates[o.id] = estimateFor(o.id, trueValue, rng);
  for (const o of RIVALS) bids[o.id] = bidFor(o.id, estimates[o.id], o.id === 'donna' && donnaHungry, rng, memory[o.id]);

  const tamperers = {};
  for (const o of RIVALS) {
    tamperers[o.id] = tamperDecision(o.id, rng, memory[o.id], roundIdx, totalRounds, behind);
  }
  if (roundIdx === 0) {
    const anchor = trueValue;
    bids.count = Math.min(bids.count, Math.round(anchor * OPENING.count));
    bids.donna = Math.min(bids.donna, Math.round(anchor * OPENING.donna));
    bids.gobbo = Math.min(bids.gobbo, Math.round(anchor * OPENING.gobbo));
    const opener = ['gobbo', 'donna', 'count'][roundIdx % 3];
    tamperers.count = opener === 'count';
    tamperers.donna = opener === 'donna';
    tamperers.gobbo = opener === 'gobbo';
  }

  const rivals = {};
  for (const o of RIVALS) {
    const posture = postureOf(o.id, bids[o.id], estimates[o.id], tamperers[o.id]);
    const t = tellsFor(o.id, tamperers[o.id], rng, roundIdx, posture);
    // substitution: contents swapped for a stronger number after sealing
    const finalBid = tamperers[o.id] ? Math.round(bids[o.id] * SUBSTITUTE_MULT) : bids[o.id];
    rivals[o.id] = {
      id: o.id,
      estimate: estimates[o.id],
      writtenBid: bids[o.id],       // what they honestly wrote
      bid: finalBid,                // what the envelope will actually open to
      tampered: tamperers[o.id],
      crackSeen: roundIdx === 0 && tamperers[o.id] ? true : t.crackSeen,
      posture,
      tells: t.tells,
      anim: t.anim,
      hungry: o.id === 'donna' ? donnaHungry : undefined,
    };
  }
  return { trueValue, rivals, donnaHungry };
}

/**
 * Resolve the round after the player-driven opening.
 * playerForge: null | { target: rivalId|'own', writtenBid } — what the knife wrote.
 * accusation: null | rivalId. Player bids are plain numbers.
 * Returns the full epistemic epilogue: what was opened, what was verified,
 * what was voided, fines, and — for the evening close — what never got checked.
 */
export function resolveRound({ deal, playerBid, playerForge, accusation, memory, rng }) {
  const openings = {};   // id -> the number that physically rises out of the envelope
  const original = {};   // id -> what was honestly written (pre-knife)
  for (const o of RIVALS) {
    original[o.id] = deal.rivals[o.id].writtenBid;
    openings[o.id] = deal.rivals[o.id].bid;
  }
  original.player = playerBid;
  openings.player = playerBid;

  const events = [];
  const voided = {};
  const fines = { player: 0, count: 0, donna: 0, gobbo: 0 };
  let playerCaught = null;

  // the knife: forging a rival's envelope rewrites what theirs opens to
  if (playerForge && playerForge.target !== 'own') {
    const t = playerForge.target;
    openings[t] = playerForge.writtenBid;
    events.push({ type: 'player-forgery-applied', target: t, original: original[t], written: playerForge.writtenBid });
  } else if (playerForge && playerForge.target === 'own') {
    openings.player = playerForge.writtenBid;
    events.push({ type: 'player-forgery-applied', target: 'own', original: playerBid, written: playerForge.writtenBid });
  }

  // caught red-handed at the box: the room watched the knife. The clerk
  // restores the envelope, strikes your own bid, and fines you on the spot.
  if (playerForge?.caughtRedHanded) {
    if (playerForge.target !== 'own') openings[playerForge.target] = original[playerForge.target];
    openings.player = original.player;
    voided.player = true;
    playerCaught = { redHanded: true, fine: FINES.redHandedBase + Math.round(playerBid * 0.1) };
    fines.player += playerCaught.fine;
    events.push({ type: 'player-caught', redHanded: true, fine: playerCaught.fine, target: playerForge.target });
  }

  // verification is social: only what the player accuses gets checked
  if (accusation && !voided.player) {
    memory[accusation].timesAccused += 1;
    const rival = deal.rivals[accusation];
    if (rival.tampered) {
      voided[accusation] = true;
      fines[accusation] += FINES.caught;
      memory[accusation].timesCaught += 1;
      memory[accusation].fear += 1;
      fines.player -= FINES.catchReward;
      events.push({ type: 'opponent-caught', id: accusation, reward: FINES.catchReward });
    } else {
      fines.player += FINES.falseAccusation;
      memory[accusation].grudge += 1;
      events.push({ type: 'false-accusation', id: accusation, fine: FINES.falseAccusation });
    }
  }

  // settlement over valid bids — voided envelopes count for nothing
  const valid = {};
  for (const id of Object.keys(openings)) if (!voided[id]) valid[id] = openings[id];
  const seatOf = { count: 0, donna: 1, gobbo: 2, player: 3 };
  const ranked = Object.entries(valid).sort((a, b) => b[1] - a[1] || seatOf[a[0]] - seatOf[b[0]]);
  const winnerId = ranked.length ? ranked[0][0] : 'player';
  const secondPrice = ranked.length > 1 ? ranked[1][1] : (valid[winnerId] || 0);
  const winnerIndex = seatOf[winnerId];

  // what never got checked — the epilogue's material. An unverified
  // substitution stands: the cheat is real money.
  const unverifiedCheats = RIVALS
    .filter((o) => deal.rivals[o.id].tampered && !voided[o.id])
    .map((o) => ({ id: o.id, written: original[o.id], stood: openings[o.id], won: winnerId === o.id }));
  if (playerForge && !playerForge.caughtRedHanded && playerForge.target !== 'own') {
    unverifiedCheats.push({ id: 'player', target: playerForge.target, written: playerForge.writtenBid, won: winnerIndex === 3, player: true });
  }

  return {
    openings, original, voided, fines, events, winnerIndex, winnerId, secondPrice,
    unverifiedCheats,
    allBidsInSeatOrder: [openings.count, openings.donna, openings.gobbo, openings.player],
  };
}

// what the verdict can say about the reading you did — or didn't
export function readingLines(deal, winnerId) {
  const lines = [];
  for (const o of RIVALS) {
    const r = deal.rivals[o.id];
    const text = r.posture === 'strong' ? o.readbackStrong : o.readbackWeak;
    lines.push({ id: o.id, posture: r.posture, text, bid: r.bid, tampered: r.tampered, crackSeen: r.crackSeen });
  }
  return lines;
}
