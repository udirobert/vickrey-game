// Read-only balance probe for VICKREY: imports the game's own pure engine.
const R = '/tmp/vk_sim_src/';
const { createNight, createRound, sealAll, playerTamper, revealRound } = await import(R + 'game.js');
const { makeRng } = await import(R + 'rng.js');
const { makeNonce } = await import(R + 'commit.js');

const policies = {
  'honest bid, never accuse':            { bid: e => e },
  'honest bid, accuse on crack':         { bid: e => e, crack: true },
  'never win (bid 1), accuse on crack':  { bid: e => 1, crack: true },
  'shade 0.9x, accuse on crack':         { bid: e => Math.round(e * 0.9), crack: true },
  'overbid 1.2x, accuse on crack':       { bid: e => Math.round(e * 1.2), crack: true },
  'honest + whisper Gobbo every lot':    { bid: e => e, crack: true, whisperGobbo: true },
  'honest, then PERFECT forge to 1.35x': { bid: e => e, crack: true, forge: 1.35 },
  'just bid 1.35x up front (no forge)':  { bid: e => Math.round(e * 1.35), crack: true },
};

async function playNight(seed, pol) {
  const night = createNight(seed);
  const rng = makeRng(seed ^ 0xbeef);
  const lots = [];
  for (let i = 0; i < night.roundCount; i++) {
    const round = createRound(night, i, rng);
    const est = round.estimates.player;
    round.playerBid = Math.max(1, pol.bid(est));
    round.playerNonce = makeNonce(rng);
    await sealAll(round);
    let extra = 0;
    for (const id of ['count', 'braggart', 'gobbo']) {
      const p = round.perceive[id];
      let accuse = pol.crack && p.crackSeen;
      if (pol.whisperGobbo && id === 'gobbo') { extra -= 6; night.purse -= 6; if (p.posture === 'strong') accuse = true; }
      if (accuse) round.playerAccusations.push(id);
    }
    if (pol.forge) await playerTamper(round, Math.round(est * pol.forge), rng, { crackOverride: false });
    const res = await revealRound(round, rng);
    lots.push({ i, net: res.playerNet + extra, won: res.winner === 'player', profit: res.playerProfit,
                caught: res.events.some(e => e.type === 'opponent-caught' && e.reward),
                crackAny: ['count','braggart','gobbo'].some(id => round.perceive[id].crackSeen),
                hasCue: 'cue' in round.perceive.gobbo, v: res.trueValue, price: res.price });
  }
  return { purse: night.purse, lots };
}

const N = 1500;
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const pct = (a, q) => [...a].sort((x, y) => x - y)[Math.floor(q * (a.length - 1))];
console.log(`seeds: ${N} nights per policy (start purse 100)\n`);
let detail = null;
for (const [name, pol] of Object.entries(policies)) {
  const purses = [], all = [];
  for (let s = 0; s < N; s++) {
    const r = await playNight(20260101 + s * 7919, pol);
    purses.push(r.purse); all.push(r.lots);
  }
  console.log(name.padEnd(38), 'final purse mean', mean(purses).toFixed(1).padStart(6), ' p10', String(pct(purses, .1)).padStart(4), ' p50', String(pct(purses, .5)).padStart(4), ' p90', String(pct(purses, .9)).padStart(4));
  if (name === 'honest bid, accuse on crack') detail = all;
}
const flat = detail.flat();
const won = flat.filter(l => l.won);
console.log('\n--- "honest bid, accuse on crack" (the sensible first-timer who understands the rules) ---');
console.log('lots won by player:            ', (100 * won.length / flat.length).toFixed(1) + '%');
console.log('mean profit when winning:      ', mean(won.map(l => l.profit)).toFixed(2), 'd   (mean lot worth', mean(flat.map(l => l.v)).toFixed(1) + 'd)');
console.log('wins that LOSE money:          ', (100 * won.filter(l => l.profit < 0).length / won.length).toFixed(1) + '%');
console.log('lots where purse does not move:', (100 * flat.filter(l => l.net === 0).length / flat.length).toFixed(1) + '%');
console.log('lots with |net| <= 3d:         ', (100 * flat.filter(l => Math.abs(l.net) <= 3).length / flat.length).toFixed(1) + '%');
console.log('lots with a visible crack:     ', (100 * flat.filter(l => l.crackAny).length / flat.length).toFixed(1) + '%');
for (const k of [1, 2, 3]) {
  console.log(`nights where first ${k} lot(s) all net 0:`, (100 * detail.filter(n => n.slice(0, k).every(l => l.net === 0)).length / detail.length).toFixed(1) + '%',
              `| first ${k} lot(s) all |net|<=3:`, (100 * detail.filter(n => n.slice(0, k).every(l => Math.abs(l.net) <= 3)).length / detail.length).toFixed(1) + '%',
              `| any crack visible in first ${k}:`, (100 * detail.filter(n => n.slice(0, k).some(l => l.crackAny)).length / detail.length).toFixed(1) + '%');
}
console.log('share of total gains from catches vs bidding:');
const catchGain = 10 * flat.filter(l => l.caught).length, bidGain = won.reduce((s, l) => s + l.profit, 0);
console.log('  catches', catchGain, 'd  | auction profit', bidGain, 'd  over', detail.length, 'nights');
console.log('\nperceive carries cue/anim field:', flat[0].hasCue);
