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
    visualTell: { strong: { anim: 'cuff-steady', cue: 'Cuff crisp' }, weak: { anim: 'wax-worry', cue: 'Worries wax' } },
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
    visualTell: { strong: { anim: 'fan-fast', cue: 'Fan rapid' }, weak: { anim: 'fan-slow', cue: 'Fan lazy' } },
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
    visualTell: { strong: { anim: 'box-lean', cue: 'Eyes the box' }, weak: { anim: 'hood-recoil', cue: 'Keeps back' } },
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

// Sealed bid logic — personality in one function each.
export function bidFor(id, est, lot, rng, mem, roundIdx) {
  let bid = est;
  if (id === 'count') {
    // truthful: bids his estimate, rounded down slightly for prudence
    bid = Math.max(1, Math.floor(est * rng.range(0.97, 1.0)));
  } else if (id === 'braggart') {
    // overbids prestige, underbids humble; spite raises her ceiling
    const prestige = lot.props.includes('prestige');
    let mult = prestige ? rng.range(1.15, 1.45) : rng.range(0.8, 0.95);
    mult += mem.grudge * 0.05; // spite: outbidding you becomes the point
    bid = Math.max(1, Math.round(est * mult));
  } else {
    // gobbo bids shrewd-low; he expects his other advantage
    bid = Math.max(1, Math.round(est * rng.range(0.82, 0.95)));
    // fear after being caught makes him bid straighter
    if (mem.fear > 0) bid = Math.max(1, Math.round(est * rng.range(0.92, 1.0)));
  }
  return bid;
}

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
  let p = 0.18 + escalation * 0.45; // 18% early, ~63% by the last round
  p *= Math.max(0.2, 1 - mem.fear * 0.45 - (mem.timesAccused || 0) * 0.12);
  if ((mem.timesAccused || 0) >= 2) p *= 0.6; // blind accusation-spam starves him out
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
  const crackSeen = didTamper && rng.chance(0.45 + roundIdx * 0.05);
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
