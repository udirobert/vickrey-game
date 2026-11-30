const R = '/tmp/vk_sim_src/';
const { createNight, createRound, sealAll, revealRound, playerTamper, canForge } = await import(R + 'game.js');
const { makeRng, mulberry32 } = await import(R + 'rng.js');
const { makeNonce } = await import(R + 'commit.js');
const RIV = ['count', 'braggart', 'gobbo'];
async function playNight(seed, pol) {
  const night = createNight(seed); const rng = makeRng(seed ^ 0xbeef); const skill = mulberry32(seed ^ 0x5eed);
  let caughtN = 0, framedN = 0;
  for (let i = 0; i < night.roundCount; i++) {
    const round = createRound(night, i, rng);
    round.playerBid = round.estimates.player; round.playerNonce = makeNonce(rng);
    await sealAll(round);
    const acc = new Set(RIV.filter(id => round.perceive[id].crackSeen));
    if (pol.forge && i > 0) {
      // target: the rival most likely to set the price (highest envelope other than a visible cheat) — a real player can't see this; use 'count' or 'best'
      let cands = ['count', 'braggart', 'gobbo'].filter(id => canForge(round, id) && !acc.has(id));
      if (pol.forge === 'best') cands = cands.sort((a, b) => round.seals[b].opening.bid - round.seals[a].opening.bid);
      const target = cands[0];
      if (target) {
        const smooth = skill() < pol.skill;
        await playerTamper(round, 1, rng, { crackOverride: !smooth, target });
        if (pol.frame) acc.add(target);
      }
    }
    round.playerAccusations.push(...acc);
    const res = await revealRound(round, rng);
    if (res.events.some(e => e.type === 'player-caught')) caughtN++;
    if (res.events.some(e => e.type === 'opponent-caught' && e.framed && e.reward)) framedN++;
  }
  return { purse: night.purse, caughtN, framedN };
}
const N = 600; const mean = a => a.reduce((s, x) => s + x, 0) / a.length; const pct = (a, q) => [...a].sort((x, y) => x - y)[Math.floor(q * (a.length - 1))];
const pols = { 'baseline: honest + accuse cracks': {} };
for (const skill of [0.5, 0.7, 0.85, 1.0]) {
  pols[`forge Count->1 every lot, skill ${skill}`] = { forge: 'count', skill };
  pols[`forge+FRAME Count every lot, skill ${skill}`] = { forge: 'count', skill, frame: true };
}
pols['forge top rival (oracle) ->1, skill 0.85'] = { forge: 'best', skill: 0.85 };
for (const [name, pol] of Object.entries(pols)) {
  const rs = []; for (let s = 0; s < N; s++) rs.push(await playNight(20260101 + s * 7919, pol));
  const p = rs.map(r => r.purse);
  console.log(name.padEnd(44), 'mean', mean(p).toFixed(1).padStart(6), 'p10', String(pct(p, .1)).padStart(4), 'p90', String(pct(p, .9)).padStart(4), '| caught/night', mean(rs.map(r => r.caughtN)).toFixed(2), '| frames/night', mean(rs.map(r => r.framedN)).toFixed(2));
}
