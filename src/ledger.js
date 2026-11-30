// The dawn ledger — what persists across nights. Grudges cool overnight but
// do not vanish: memory is the city's primitive, carried in localStorage.
const KEY = 'vickrey-dawn';

export function loadLedger() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const j = JSON.parse(raw);
    if (!j || typeof j !== 'object') return null;
    return j;
  } catch (e) { return null; }
}

// which rival opens the night with a swapped envelope: rotates across all
// three on every load and every WALK AGAIN, persisted in localStorage.
let memPlays = 0;
export function nextOpenerIdx(seed) {
  let n = memPlays;
  try {
    const raw = localStorage.getItem('vickrey-opener');
    n = raw == null ? memPlays : (parseInt(raw, 10) || 0);
  } catch (e) {}
  try { localStorage.setItem('vickrey-opener', String(n + 1)); } catch (e) {}
  memPlays = n + 1;
  return (Math.abs(seed) + n) % 3;
}

export function blankLedger() {
  return { nights: 0, bestPurse: 0, grudges: { count: 0, braggart: 0, gobbo: 0 } };
}

// grudges carried into a new night: they cool by one each dawn, never below zero
export function carriedGrudges() {
  const l = loadLedger();
  if (!l || !l.grudges) return { count: 0, braggart: 0, gobbo: 0 };
  return {
    count: Math.max(0, (l.grudges.count || 0) - 1),
    braggart: Math.max(0, (l.grudges.braggart || 0) - 1),
    gobbo: Math.max(0, (l.grudges.gobbo || 0) - 1),
  };
}

// write the night's outcome back at dawn: grudges as they stand, purse records.
// keyed by seed — replaying the same night updates records but doesn't double-count.
export function recordDawn(night) {
  const l = loadLedger() || blankLedger();
  const sameNight = l.lastSeed === night.seed;
  const out = {
    nights: sameNight ? (l.nights || 1) : (l.nights || 0) + 1,
    bestPurse: Math.max(l.bestPurse || 0, night.purse),
    isRecord: night.purse > (l.bestPurse || 0),
    grudges: {
      count: Math.min(4, night.memory.count.grudge),
      braggart: Math.min(4, night.memory.braggart.grudge),
      gobbo: Math.min(4, night.memory.gobbo.grudge),
    },
    lastSeed: night.seed,
  };
  try { localStorage.setItem(KEY, JSON.stringify(out)); } catch (e) {}
  return out;
}
