// VICKREY — live reactive rival agents (limbo-style tick loop).
// During 'tamper' each rival sweeps a desynced gaze cone across the table;
// watchingCenter = their eyes are on YOUR envelope. During 'tells' the
// handheld candlelight warms portraits into readable reactions — and a
// cracked Gobbo learns to shield his seal.

const IDS = ['count', 'braggart', 'gobbo'];

export function createRivalBrain(round, memory) {
  const agents = {};
  IDS.forEach((id, i) => {
    const p = round.perceive ? round.perceive[id] : {};
    agents[id] = {
      id,
      state: 'idle',
      litTime: 0,
      lit: false,
      gazeAngle: 0,
      // shared sweep speed + 120deg-staggered phases guarantee rhythmic
      // ~1.4-1.9s all-unwatched windows (watch events never collide)
      gazePhase: i * (Math.PI * 2 / 3) + 0.4,
      gazeSpeed: 0.45,
      watchingCenter: false,
      suspicion: Math.min(0.6, (memory[id].timesAccused || 0) * 0.15),
      posture: p.posture || 'neutral',
      cracked: !!p.crackSeen,
    };
  });

  function tick(dt, bb) {
    for (const id of IDS) {
      const a = agents[id];
      if (bb.phase === 'tamper') {
        a.lit = false; a.litTime = 0;
        a.gazePhase += dt * a.gazeSpeed * Math.min(1.3, 1 + round.escalation * 0.45 + a.suspicion * 0.35);
        a.gazeAngle = Math.sin(a.gazePhase);
        a.watchingCenter = Math.abs(a.gazeAngle) < 0.09;
        a.state = a.watchingCenter ? 'watching' : 'idle';
      } else if (bb.phase === 'tells') {
        a.watchingCenter = false;
        const r = bb.envRects && bb.envRects[id];
        let lit = false;
        if (bb.lightActive && r) {
          const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
          lit = Math.hypot(cx - bb.lightX, cy - bb.lightY) < 82;
        }
        a.lit = lit;
        if (lit) {
          a.litTime += dt;
          a.state = (id === 'gobbo' && a.cracked && a.litTime > 1.25)
            ? 'shield-seal' : 'lit-react';
        } else {
          a.litTime = Math.max(0, a.litTime - dt * 1.8);
          if (a.litTime === 0) a.state = 'idle';
        }
      } else {
        a.state = 'idle';
        a.lit = false;
        a.litTime = 0;
        a.watchingCenter = false;
      }
    }
  }

  return {
    tick,
    agents,
    getAgent(id) { return agents[id]; },
    anyWatchingPlayer() { return IDS.some(id => agents[id].watchingCenter); },
  };
}
