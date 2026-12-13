// The testimony — the shareable artifact. Wordle's lesson: a compact,
// spoiler-aware trophy that means little until you've played and everything
// after. Text-first so it pastes anywhere; the wax glyphs carry the brand.

function padRow(label, value) {
  return `${label} ${value}`;
}

const GLYPH = { profit: '⚜', loss: '†', even: '·', lost: '—' };

// Compact evening card: three lots as glyphs + the purse + the hook.
// No opponent bids revealed beyond what the player saw — but the paper
// table opens everything anyway, so the texture is in profit and drama.
export function eveningTestimony({ series, career, dateKey }) {
  const marks = series.history.map((entry) => {
    if (entry.winnerIndex !== 3) return GLYPH.lost;
    if (entry.delta > 0) return GLYPH.profit;
    if (entry.delta < 0) return GLYPH.loss;
    return GLYPH.even;
  }).join(' ');
  const purse = series.purse;
  const sign = purse > 0 ? '+' : purse < 0 ? '−' : '';
  const name = career?.name ? `${career.name} — ` : '';
  const lines = [
    `THE PERFECT SEAL · the evening of ${dateKey}`,
    `${name}${marks} · purse ${sign}${Math.abs(purse)}d`,
    ``,
    `Paper opened every envelope tonight.`,
    `At the Perfect Seal table, the losers never open.`,
    `vickrey-perfect-seal.snapflip.workers.dev`,
  ];
  return lines.join('\n');
}

// Chain verdict testimony: the two facts the chain opened, framed so the
// confidentiality is the brag. The losing seals are the point.
export function sealTestimony({ title, estimate, won, price, career }) {
  const name = career?.name ? `${career.name} — ` : '';
  const outcome = won
    ? `I took it, paying ${price}d — the runner-up's number, not mine.`
    : `Outwritten. The winner paid ${price}d. What the losers wrote, no one will ever know.`;
  return [
    `THE PERFECT SEAL · ${title}`,
    `${name}${outcome}`,
    ``,
    `Four sealed a number. Two facts opened. The other envelopes are not hidden —`,
    `they are uncomputable. Fully homomorphic encryption, settled on Sepolia.`,
    `vickrey-perfect-seal.snapflip.workers.dev`,
  ].join('\n');
}
