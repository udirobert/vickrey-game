// The three masked bidders. Consistent, learnable personalities — shaped
// uncertainty: a player who watches can narrow what each will do.
// Memory is cheap state that produces stories: grudges, fear, contempt.

export const OPPONENTS = [
  {
    id: 'count',
    name: 'Count Veridio',
    epithet: 'the Honest Count',
    mask: 'white', // white volto — the bauta
    blurb: 'Bids what things are worth. Never more. It has cost him fortunes and made him more.',
    baseTells: ['adjusts his cuff exactly twice', 'never looks at the crowd', 'nods once at fair prices'],
    // bid-correlated: what his behavior leaks about the envelope
    strongTells: ['unfolds and refolds his cuff once — settled, certain', 'meets your eyes through the white mask: measuring'],
    weakTells: ['fingers the wax of his own envelope, unsatisfied', 'glances at the lot a second time'],
    visualTell: { strong: { anim: 'cuff-steady', cue: 'settles his cuff' }, weak: { anim: 'wax-worry', cue: 'worries at his wax' } },
  },
  {
    id: 'braggart',
    name: 'Donna Superba',
    epithet: 'the Braggart',
    mask: 'gold',
    blurb: 'Wins for the winning. Bleeds for it after. Prestige lots make her reckless.',
    baseTells: ['laughs at cheap lots'],
    strongTells: ['fans herself fast — the fan never lies about wanting', 'leans forward over the rail, hungry', 'drums her nails on the balustrade, impatient to win'],
    weakTells: ['fans herself slow, barely interested', 'examines her nails while the lot is shown', 'sighs at the lot like a creditor'],
    visualTell: { strong: { anim: 'fan-fast', cue: 'fans herself briskly' }, weak: { anim: 'fan-slow', cue: 'fans herself lazily' } },
  },
  {
    id: 'gobbo',
    name: 'Il Gobbo',
    epithet: 'the hunchback',
    mask: 'black',
    blurb: 'They say he knows the clerk. They say envelopes change around him. Nobody says it to his face.',
    baseTells: ['smiles when envelopes drop'],
    strongTells: ['watches the lion’s mouth, not the lot — and smiles at it', 'drifts toward the box with purpose'],
    weakTells: ['keeps his distance from the lion tonight', 'watches the lot, for once, like an honest man'],
    visualTell: { strong: { anim: 'box-lean', cue: "eyes the lion's box" }, weak: { anim: 'hood-recoil', cue: 'keeps his distance' } },
  },
];

// Per-opponent mutable state across the night.
export function makeOpponentState() {
  return {
    count:    { grudge: 0, fear: 0, timesAccused: 0, timesCaught: 0 },
    braggart: { grudge: 0, fear: 0, timesAccused: 0, timesCaught: 0 },
    gobbo:    { grudge: 0, fear: 0, timesAccused: 0, timesCaught: 0 },
  };
}

// Estimate: each bidder gets a noisy read of the lot's true value.
// noise scale shrinks for the Count (he is a good appraiser).
export function estimateFor(id, trueValue, rng, noiseMult = 1) {
  const noiseScale = (id === 'count' ? 0.06 : id === 'braggart' ? 0.12 : 0.10) * noiseMult;
  const err = (rng.next() * 2 - 1) * noiseScale * trueValue;
  return Math.max(1, Math.round(trueValue + err));
}

// Honest-bid habits as a fraction of each bidder's own appraisal. The room
// shades: nobody honest pays full worth, so a lot won cleanly leaves a margin.
export const BID = {
  count: [0.86, 0.95],
  braggart: [0.72, 0.90],
  braggartPrestige: [1.12, 1.40],
  braggartReckless: 0.65,
  gobbo: [0.74, 0.88],
  gobboFear: [0.84, 0.94],
};

// Posture: is this bid at the confident end of the bidder's own habit?
// A substituted envelope always reads strong — the tell the cue leaks.
export function postureOf(id, bid, est, mem, tampered) {
  if (tampered) return 'strong';
  if (id === 'braggart') return bid >= est ? 'strong' : 'weak';
  const r = id === 'count' ? BID.count : (mem && mem.fear > 0 ? BID.gobboFear : BID.gobbo);
  // the Count reads strong half the time; Il Gobbo only at the very top of
  // his honest habit — so on him the cue is a real, uncertain hunch
  const q = id === 'count' ? 0.5 : 0.9;
  return bid >= est * (r[0] + (r[1] - r[0]) * q) ? 'strong' : 'weak';
}

// Sealed bid logic — personality in one function each.
export function bidFor(id, est, lot, rng, mem, roundIdx) {
  let bid = est;
  if (id === 'count') {
    // prudent: never more than it is worth, and a careful margin under
    bid = Math.max(1, Math.floor(est * rng.range(BID.count[0], BID.count[1])));
  } else if (id === 'braggart') {
    // overbids prestige, underbids humble; spite raises her ceiling
    const prestige = lot.props.includes('prestige');
    // prestige goes to her head — most nights, not every night
    const reckless = prestige && rng.chance(BID.braggartReckless);
    let mult = reckless ? rng.range(BID.braggartPrestige[0], BID.braggartPrestige[1]) : rng.range(BID.braggart[0], BID.braggart[1]);
    mult += mem.grudge * 0.05; // spite: outbidding you becomes the point
    bid = Math.max(1, Math.round(est * mult));
  } else {
    // gobbo bids shrewd-low; he expects his other advantage
    bid = Math.max(1, Math.round(est * rng.range(BID.gobbo[0], BID.gobbo[1])));
    // fear after being caught makes him bid straighter
    if (mem.fear > 0) bid = Math.max(1, Math.round(est * rng.range(BID.gobboFear[0], BID.gobboFear[1])));
  }
  return bid;
}

export const TAMPER = { base: 0.38, ramp: 0.40, fear: 0.20, accused: 0.05, crackBase: 0.58, crackRamp: 0.05 };

// Does this opponent attempt a substitution this round?
// Escalation: gobbo grows bolder across the night; fear restrains him.
export function tamperDecision(id, rng, mem, roundIdx, totalRounds, behind) {
  const escalation = roundIdx / totalRounds; // 0 → 1
  if (id === 'braggart') {
    // desperation: only late, only when behind, and never if she was caught before
    if (roundIdx < totalRounds - 2 || mem.timesCaught > 0) return false;
    return rng.chance(behind ? 0.4 : 0.08);
  }
  if (id !== 'gobbo') return false;
  let p = TAMPER.base + escalation * TAMPER.ramp;
  p *= Math.max(0.2, 1 - mem.fear * TAMPER.fear - (mem.timesAccused || 0) * TAMPER.accused);
  if ((mem.timesAccused || 0) >= 3) p *= 0.6; // blind accusation-spam starves him out
  return rng.chance(p);
}

// What the player might see during the tells phase.
// Tells are INFORMATIVE: aggressive bidding leaks hunger, timid bidding leaks
// disinterest. Watchers can narrow the hidden information — that is the game.
// posture: 'strong' | 'weak' — derived from bid vs estimate in game.js
export function tellsFor(id, didTamper, rng, roundIdx, posture) {
  const opp = OPPONENTS.find(o => o.id === id);
  const tells = [];
  const n = roundIdx < 2 ? 2 : 1; // early rounds leak more (privacy tiers nod)
  // one posture tell always — the information channel — plus flavor early
  const posturePool = posture === 'strong' ? opp.strongTells : opp.weakTells;
  if (posturePool && posturePool.length) tells.push(posturePool[Math.floor(rng.next() * posturePool.length)]);
  const pool = [...opp.baseTells];
  while (tells.length < n && pool.length) {
    const idx = Math.floor(rng.next() * pool.length);
    tells.push(pool.splice(idx, 1)[0]);
  }
  // the crack: if he tampered, a chance the player catches the visible sign
  const crackSeen = didTamper && rng.chance(TAMPER.crackBase + roundIdx * TAMPER.crackRamp);
  const vt = opp.visualTell ? opp.visualTell[posture] : null;
  return { crackSeen, tells, anim: vt ? vt.anim : null, cue: vt ? vt.cue : null };
}

// AI accusation of the PLAYER: if the player tampered and the crack was
// visible to the room, sharp-eyed opponents may accuse.
export function aiAccuses(playerCrackVisible, id, rng, mem) {
  if (!playerCrackVisible) return false;
  const base = id === 'count' ? 0.55 : id === 'braggart' ? 0.35 : 0.15; // gobbo rarely accuses — glass houses
  return rng.chance(base + mem.grudge * 0.2);
}
