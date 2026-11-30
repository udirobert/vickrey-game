const R = '/tmp/vk_sim_src/';
const { createNight, createRound, sealAll, revealRound, whisperRead, WHISPER_COST } = await import(R + 'game.js');
const { makeRng } = await import(R + 'rng.js');
const { makeNonce } = await import(R + 'commit.js');
const RIV = ['count', 'braggart', 'gobbo'];
const above = (round, id) => { const { lo, hi } = whisperRead(round, id); return lo > round.estimates.player; };
const policies = {
  'honest bid, never accuse':               { bid: e => e },
  'honest bid, accuse on crack':            { bid: e => e, crack: true },
  'never win (bid 1), accuse on crack':     { bid: e => 1, crack: true },
  'shade 0.9x, accuse on crack':            { bid: e => Math.round(e * 0.9), crack: true },
  'overbid 1.3x, accuse on crack':          { bid: e => Math.round(e * 1.3), crack: true },
  'overbid max 1.8x, accuse on crack':      { bid: e => Math.round(e * 1.8), crack: true },
  'honest + crack + HUNCH (Gobbo strong)':  { bid: e => e, crack: true, hunch: true },
  'honest + crack + whisper Gobbo if strong': { bid: e => e, crack: true, whisperIfStrong: true },
  'honest + crack + whisper Gobbo always':  { bid: e => e, crack: true, whisperAlways: true },
  'honest + crack + whisper ALL always':    { bid: e => e, crack: true, whisperAll: true },
  'accuse Gobbo blindly every lot':         { bid: e => e, crack: true, spam: true },
};
async function playNight(seed, pol) {
  const night = createNight(seed); const rng = makeRng(seed ^ 0xbeef); const lots = [];
  for (let i = 0; i < night.roundCount; i++) {
    const round = createRound(night, i, rng);
    const est = round.estimates.player;
    round.playerBid = Math.max(1, pol.bid(est)); round.playerNonce = makeNonce(rng);
    await sealAll(round);
    let extra = 0;
    const acc = new Set();
    for (const id of RIV) if (pol.crack && round.perceive[id].crackSeen) acc.add(id);
    const g = round.perceive.gobbo;
    if (i > 0 && !g.crackSeen) {
      if (pol.spam) acc.add('gobbo');
      if (pol.hunch && g.posture === 'strong') acc.add('gobbo');
      if ((pol.whisperIfStrong && g.posture === 'strong') || pol.whisperAlways) { extra -= WHISPER_COST; if (above(round, 'gobbo')) acc.add('gobbo'); }
    }
    if (pol.whisperAll && i > 0) for (const id of RIV) { if (round.perceive[id].crackSeen) continue; extra -= WHISPER_COST; if (id !== 'braggart' && above(round, id)) acc.add(id); }
    night.purse += extra;
    round.playerAccusations.push(...acc);
    const res = await revealRound(round, rng);
    lots.push({ i, net: res.playerNet + extra, won: res.winner === 'player', profit: res.playerProfit, winner: res.winner,
      caught: res.events.filter(e => e.type === 'opponent-caught' && e.reward).length, falseAcc: res.events.filter(e => e.type === 'false-accusation').length,
      crackAny: RIV.some(id => round.perceive[id].crackSeen), gTamper: round.tamperers.gobbo, gStrong: g.posture === 'strong',
      stoodForgeWin: RIV.some(id => round.tamperers[id] && !res.voided[id] && res.winner === id), v: res.trueValue, price: res.price,
      prestige: round.lot.props.includes('prestige') });
  }
  return { purse: night.purse, lots };
}
const N = +(process.argv[2] || 800);
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
const pct = (a, q) => [...a].sort((x, y) => x - y)[Math.floor(q * (a.length - 1))];
const P = (x) => (100 * x).toFixed(1) + '%';
console.log(`${N} nights per policy (start 100)`);
const det = {};
for (const [name, pol] of Object.entries(policies)) {
  const purses = [], all = [];
  for (let s = 0; s < N; s++) { const r = await playNight(20260101 + s * 7919, pol); purses.push(r.purse); all.push(r.lots); }
  console.log(name.padEnd(42), 'mean', mean(purses).toFixed(1).padStart(6), ' p10', String(pct(purses, .1)).padStart(4), ' p50', String(pct(purses, .5)).padStart(4), ' p90', String(pct(purses, .9)).padStart(4));
  det[name] = all;
}
const d = det['honest bid, accuse on crack']; const flat = d.flat(); const won = flat.filter(l => l.won);
console.log('\n--- honest bid, accuse on crack ---');
const l1 = d.map(n => n[0]);
console.log('LOT 1: net mean', mean(l1.map(l => l.net)).toFixed(1), 'min', Math.min(...l1.map(l => l.net)), 'p10', pct(l1.map(l => l.net), .1), '| player wins', P(mean(l1.map(l => +l.won))), '| caught', P(mean(l1.map(l => +(l.caught > 0)))));
const l1miss = det['honest bid, never accuse'].map(n => n[0]);
console.log('LOT 1 if NOT accusing: net mean', mean(l1miss.map(l => l.net)).toFixed(1), '| player wins', P(mean(l1miss.map(l => +l.won))), '| min', Math.min(...l1miss.map(l => l.net)));
for (const k of [1, 2, 3, 4, 5, 6]) { const lk = d.map(n => n[k]); console.log(`LOT ${k + 1}: net mean ${mean(lk.map(l => l.net)).toFixed(1)} | net==0 ${P(mean(lk.map(l => +(l.net === 0))))} | win ${P(mean(lk.map(l => +l.won)))} | crack visible ${P(mean(lk.map(l => +l.crackAny)))} | gobbo tampers ${P(mean(lk.map(l => +l.gTamper)))} | forger takes lot ${P(mean(lk.map(l => +l.stoodForgeWin)))}`); }
console.log('lots won:', P(won.length / flat.length), '| mean profit when winning:', mean(won.map(l => l.profit)).toFixed(2), '| wins that lose money:', P(won.filter(l => l.profit < 0).length / won.length));
console.log('lots 2-3 both net 0:', P(mean(d.map(n => +(n[1].net === 0 && n[2].net === 0)))), '| purse after 3 lots mean:', (100 + mean(d.map(n => n[0].net + n[1].net + n[2].net))).toFixed(1), 'p10:', 100 + pct(d.map(n => n[0].net + n[1].net + n[2].net), .1));
console.log('per night: catches', mean(d.map(n => n.reduce((s, l) => s + l.caught, 0))).toFixed(2), '| auction profit', mean(d.map(n => n.reduce((s, l) => s + l.profit, 0))).toFixed(1), '| gobbo tampers', mean(d.map(n => n.filter(l => l.gTamper).length)).toFixed(2), '| prestige lots', mean(d.map(n => n.filter(l => l.prestige).length)).toFixed(2));
{ const w = det['honest + crack + whisper Gobbo always'].flat().filter(l => l.i > 0 && !l.crackAny);
  console.log('whisper test on Gobbo (no crack): tampered & caught', P(mean(w.filter(l => l.gTamper).map(l => +(l.caught > 0)))), '| honest & falsely accused', P(mean(w.filter(l => !l.gTamper).map(l => +(l.falseAcc > 0))))); }
const h = det['honest + crack + HUNCH (Gobbo strong)'].flat().filter(l => l.i > 0 && l.gStrong && !l.crackAny);
console.log('hunch: P(Gobbo tampered | strong cue, no crack) =', P(mean(h.map(l => +l.gTamper))), ' n=', h.length);
