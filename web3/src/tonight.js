// Tonight's table — scarcity and synchrony. The same three lots, the same
// Donna, the same Gobbo, for every player everywhere on the same date.
// The water cooler is the point: "did the fan lie to you too?"
// Pure functions, no DOM.

// mulberry32 — small deterministic PRNG, seeded from the date string.
export function seededRng(seedString) {
  let h = 1779033703 ^ seedString.length;
  for (let i = 0; i < seedString.length; i++) {
    h = Math.imul(h ^ seedString.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function rng() {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

export function tonightKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

// Deterministic rotation of the lot catalog for tonight: same order
// worldwide. round picks within that order.
export function tonightOrdering(count, key = tonightKey()) {
  const rng = seededRng(`vickrey-evening-${key}`);
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function rngForRound(round, key = tonightKey()) {
  return seededRng(`vickrey-deal-${key}-${round}`);
}

// The featured chain lot for tonight — rotated across the directed lots so
// returning players meet a fresh table and same-night players share one.
export function featuredChainLotId(directedIds, key = tonightKey()) {
  if (!directedIds.length) return null;
  const rng = seededRng(`vickrey-feature-${key}`);
  return directedIds[Math.floor(rng() * directedIds.length)];
}

// Stairwell gossip — the house feels inhabited. In practice this is ambient
// fiction (the room is admittedly a rehearsal); it never poses as chain
// data. Seeded by the date so tonight's gossip is the same everywhere —
// one more thing players can recognize in each other's accounts.
export function stairwellGossip(career, key = tonightKey()) {
  const rng = seededRng(`vickrey-gossip-${key}`);
  const lines = [];
  const pool = [
    'An agent out of the Rialto misread the fan tonight and paid for the lesson.',
    'Someone at the early sitting accused Il Gobbo with nothing in hand. The clerk fined them on the spot, and smiled.',
    'A careful hand tonight went home with profit — the Count was heard complimenting discipline, once.',
    'Two agents swore Donna looked hungry. One of them now owes the patron money. The fan does not lie twice the same way.',
    'The clerk caught a knife at the box before the candles were even lit. The stairwells are still laughing.',
    'An unsigned player won twice and left no name. The patrons dislike a mystery they are not being paid for.',
  ];
  const n = 2 + Math.floor(rng() * 2);
  while (lines.length < n && pool.length) {
    lines.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  if (career?.cheatsStoodAgainstYou > 0) {
    lines.push('Word in the stairwells: a certain hooded cheat has been seen practicing his seal-work somewhere else. Practice, here, is cheap.');
  }
  return lines;
}
