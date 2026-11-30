// VICKREY — dual-canvas VFX. bg: candlelight pool + motes + lagoon shimmer.
// fg: kinetic bursts — flying ducats, wax shards, stamp rings, smoke, deltas.
// DPR-aware, resize-safe, honors prefers-reduced-motion.

const reduce = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createFx(bgCanvas, fgCanvas) {
  const bg = bgCanvas.getContext('2d');
  const fg = fgCanvas.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  let candleLevel = 1;      // 7/7 → 1/7
  let tension = 0;          // 0..1 crimson pulse
  let dawn = false;
  let dawnMix = 0;          // eased toward `dawn`
  let t = 0;
  let raf = null;
  const parts = [];         // foreground particles
  const motes = [];         // background dust
  const candle = { x: 0, y: 0, tx: 0, ty: 0, active: false, glow: 0 };
  let emberT = 0;
  let arc = null;           // second-price golden thread {x0,y0,x1,y1,label,ph}

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    // clientWidth/Height are zoom-immune layout px; getBoundingClientRect
    // is not (it scales under CSS zoom / forced device scale)
    W = bgCanvas.parentElement.clientWidth; H = bgCanvas.parentElement.clientHeight;
    for (const c of [bgCanvas, fgCanvas]) {
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      c.style.width = W + 'px'; c.style.height = H + 'px';
    }
    bg.setTransform(dpr, 0, 0, dpr, 0, 0);
    fg.setTransform(dpr, 0, 0, dpr, 0, 0);
    motes.length = 0;
    const n = Math.round(W * H / 16000);
    for (let i = 0; i < n; i++) motes.push({
      x: Math.random() * W, y: Math.random() * H,
      r: 0.6 + Math.random() * 1.6, v: 4 + Math.random() * 10,
      ph: Math.random() * Math.PI * 2,
    });
  }

  // ---------- background ----------
  function drawBg() {
    bg.clearRect(0, 0, W, H);
    dawnMix += ((dawn ? 1 : 0) - dawnMix) * 0.04;
    const L = candleLevel;
    const cx = W / 2, cy = H * 0.58;
    const flick = 1 + Math.sin(t * 0.09) * 0.02 + Math.sin(t * 0.031) * 0.015;
    // candlelight pool — narrows & deepens as candles die
    const R = (reduce() ? 1 : flick) * (H * (0.42 + L * 0.34));
    const warm = [233, 158, 74];
    const g = bg.createRadialGradient(cx, cy, 0, cx, cy, R);
    if (dawnMix > 0.02) {
      // cool lagoon dawn wash bleeding in
      const dg = bg.createLinearGradient(0, 0, 0, H);
      dg.addColorStop(0, 'rgba(120,160,190,0.34)');
      dg.addColorStop(0.55, 'rgba(214,186,130,0.20)');
      dg.addColorStop(1, 'rgba(60,90,120,0.30)');
      bg.fillStyle = dg; bg.fillRect(0, 0, W, H);
    }
    const a0 = 0.34 * (1 - dawnMix * 0.7) * (0.55 + L * 0.45);
    g.addColorStop(0, `rgba(${warm[0]},${warm[1]},${warm[2]},${a0})`);
    g.addColorStop(0.55, `rgba(${warm[0] - 60},${warm[1] - 60},40,${a0 * 0.4})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    bg.fillStyle = g; bg.fillRect(0, 0, W, H);
    // deep shadow vignette, tighter when candles die
    const v = bg.createRadialGradient(cx, cy, R * 0.5, cx, cy, R * (1.5 - L * 0.4));
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, `rgba(12,6,4,${0.5 + (1 - L) * 0.3 - dawnMix * 0.3})`);
    bg.fillStyle = v; bg.fillRect(0, 0, W, H);
    // tension: blood-crimson pulse at edges
    if (tension > 0.01) {
      const p = tension * (0.16 + Math.sin(t * 0.11) * 0.05);
      const tv = bg.createRadialGradient(cx, cy, R * 0.3, cx, cy, R * 1.3);
      tv.addColorStop(0, 'rgba(0,0,0,0)');
      tv.addColorStop(1, `rgba(140,18,32,${p + 0.1 * tension})`);
      bg.fillStyle = tv; bg.fillRect(0, 0, W, H);
    }
    // lagoon shimmer rising near bottom late in the night
    if (L <= 0.45 && dawnMix < 0.5) {
      const amp = 2 + Math.sin(t * 0.05) * 1.2;
      bg.strokeStyle = `rgba(40,70,80,${(0.5 - L) * 0.5})`;
      bg.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        const y = H - 14 - i * 9;
        bg.beginPath();
        for (let x = 0; x <= W; x += 12) {
          const yy = y + Math.sin(x * 0.05 + t * 0.04 + i) * amp;
          x === 0 ? bg.moveTo(x, yy) : bg.lineTo(x, yy);
        }
        bg.stroke();
      }
    }
    // drifting embers / dust motes
    if (!reduce()) {
      bg.fillStyle = `rgba(240,200,110,${0.5 * (0.4 + L * 0.6)})`;
      for (const m of motes) {
        m.y -= m.v * 0.016;
        m.x += Math.sin(t * 0.02 + m.ph) * 0.15;
        if (m.y < -4) { m.y = H + 4; m.x = Math.random() * W; }
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.03 + m.ph));
        bg.globalAlpha = tw * (0.25 + L * 0.35);
        bg.beginPath(); bg.arc(m.x, m.y, m.r, 0, 7); bg.fill();
      }
      bg.globalAlpha = 1;
    }
  }

  // ---------- foreground particles ----------
  function spawn(p) { if (!reduce()) parts.push(p); }

  function drawFg(dt) {
    fg.clearRect(0, 0, W, H);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.age += dt;
      if (p.age < 0) continue; // spawn-delayed
      const k = p.age / p.life;
      if (k >= 1) { parts.splice(i, 1); if (p.done) p.done(); continue; }
      if (p.type === 'coin') {
        p.t += dt / p.dur;
        const u = Math.min(1, p.t);
        const mx = (p.x0 + p.x1) / 2, my = Math.min(p.y0, p.y1) - p.arc;
        const x = (1 - u) * (1 - u) * p.x0 + 2 * (1 - u) * u * mx + u * u * p.x1;
        const y = (1 - u) * (1 - u) * p.y0 + 2 * (1 - u) * u * my + u * u * p.y1;
        const spin = Math.abs(Math.cos(u * 9)) * 0.7 + 0.3;
        fg.save(); fg.translate(x, y); fg.rotate(p.rot + u * 6);
        fg.scale(spin, 1);
        fg.fillStyle = '#e8bb48'; fg.strokeStyle = '#241510'; fg.lineWidth = 1.2;
        fg.beginPath(); fg.arc(0, 0, 5.2, 0, 7); fg.fill(); fg.stroke();
        fg.strokeStyle = '#f8e08a'; fg.beginPath(); fg.arc(0, 0, 2.8, 0, 7); fg.stroke();
        fg.restore();
        if (u >= 1 && !p.arrived) { p.arrived = true; if (p.onArrive) p.onArrive(); }
      } else if (p.type === 'shard') {
        p.vy += 620 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.rv * dt;
        fg.save(); fg.translate(p.x, p.y); fg.rotate(p.rot);
        fg.globalAlpha = 1 - k;
        fg.fillStyle = p.color;
        fg.beginPath(); fg.moveTo(-p.s, -p.s * 0.6); fg.lineTo(p.s, -p.s * 0.2); fg.lineTo(p.s * 0.3, p.s); fg.closePath(); fg.fill();
        fg.restore();
      } else if (p.type === 'ring') {
        const r = p.r0 + (p.r1 - p.r0) * k;
        fg.globalAlpha = (1 - k) * 0.9;
        fg.strokeStyle = p.color; fg.lineWidth = 3 * (1 - k) + 0.5;
        fg.beginPath(); fg.arc(p.x, p.y, r, 0, 7); fg.stroke();
        fg.globalAlpha = 1;
      } else if (p.type === 'smoke') {
        p.y -= 26 * dt; p.x += Math.sin(p.age * 3 + p.ph) * 8 * dt; p.r += 9 * dt;
        fg.globalAlpha = (1 - k) * 0.32;
        fg.fillStyle = '#9a8f80';
        fg.beginPath(); fg.arc(p.x, p.y, p.r, 0, 7); fg.fill();
        fg.globalAlpha = 1;
      } else if (p.type === 'text') {
        p.y -= 34 * dt;
        fg.globalAlpha = 1 - k * k;
        fg.font = 'bold 17px Georgia, serif';
        fg.textAlign = 'center';
        fg.strokeStyle = 'rgba(20,10,6,.85)'; fg.lineWidth = 3.4;
        fg.strokeText(p.text, p.x, p.y);
        fg.fillStyle = p.tone === 'bad' ? '#e06070' : p.tone === 'warn' ? '#e8bb48' : '#7fd6a0';
        fg.fillText(p.text, p.x, p.y);
        fg.globalAlpha = 1;
      } else if (p.type === 'spark') {
        p.vy += 380 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        fg.globalAlpha = 1 - k;
        fg.fillStyle = '#ffd97a';
        fg.fillRect(p.x - 1.2, p.y - 1.2, 2.4, 2.4);
        fg.globalAlpha = 1;
      } else if (p.type === 'ember') {
        p.y -= 26 * dt; p.x += Math.sin(p.age * 6 + p.ph) * 10 * dt;
        fg.globalAlpha = (1 - k) * 0.85;
        fg.fillStyle = '#ffce6a';
        fg.beginPath(); fg.arc(p.x, p.y, 1.1, 0, 7); fg.fill();
        fg.globalAlpha = 1;
      }
    }
    // ---- handheld candlelight lantern cone ----
    candle.glow += ((candle.active ? 1 : 0) - candle.glow) * Math.min(1, dt * 6);
    if (candle.glow > 0.01) {
      candle.x += (candle.tx - candle.x) * Math.min(1, dt * 10);
      candle.y += (candle.ty - candle.y) * Math.min(1, dt * 10);
      const fl = reduce() ? 1 : 1 + Math.sin(t * 0.13) * 0.05 + Math.sin(t * 0.047) * 0.03;
      const g = fg.createRadialGradient(candle.x, candle.y, 0, candle.x, candle.y, 96 * fl);
      g.addColorStop(0, `rgba(255,214,130,${0.34 * candle.glow})`);
      g.addColorStop(0.35, `rgba(233,168,84,${0.16 * candle.glow})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      fg.fillStyle = g;
      fg.beginPath(); fg.arc(candle.x, candle.y, 96 * fl, 0, 7); fg.fill();
      const c2 = fg.createRadialGradient(candle.x, candle.y, 0, candle.x, candle.y, 24);
      c2.addColorStop(0, `rgba(255,236,180,${0.5 * candle.glow})`);
      c2.addColorStop(1, 'rgba(0,0,0,0)');
      fg.fillStyle = c2;
      fg.beginPath(); fg.arc(candle.x, candle.y, 24, 0, 7); fg.fill();
      if (!reduce()) {
        emberT -= dt;
        if (emberT <= 0) {
          emberT = 0.12;
          parts.push({ type: 'ember', x: candle.x + (Math.random() - 0.5) * 20, y: candle.y + (Math.random() - 0.5) * 12, ph: Math.random() * 6, age: 0, life: 0.9 });
        }
      }
    }
    // ---- second-price golden arc: live-tracked element endpoints ----
    if (arc) {
      if (!arc.from.isConnected || !arc.to.isConnected) { arc = null; }
      else {
        arc.ph += dt * 0.9;
        const cr = fgCanvas.getBoundingClientRect();
        const kx = W / cr.width, ky = H / cr.height;
        const r0 = arc.from.getBoundingClientRect();
        const r1 = arc.to.getBoundingClientRect();
        const x0 = (r0.x - cr.left) * kx + r0.width * kx / 2, y0 = (r0.y - cr.top) * ky;
        const x1 = (r1.x - cr.left) * kx + r1.width * kx / 2, y1 = (r1.y - cr.top) * ky;
        const cx = (x0 + x1) / 2;
        const cy = Math.min(y0, y1) - 44;
        const pulse = 0.75 + Math.sin(t * 0.11) * 0.25;
        fg.save();
        fg.shadowColor = 'rgba(232,187,72,.9)'; fg.shadowBlur = 10 * pulse;
        fg.strokeStyle = `rgba(243,207,107,${0.9 * pulse})`;
        fg.lineWidth = 2.6;
        fg.setLineDash([10, 7]);
        fg.lineDashOffset = -arc.ph * 40;
        fg.beginPath();
        fg.moveTo(x0, y0);
        fg.quadraticCurveTo(cx, cy, x1, y1);
        fg.stroke();
        fg.setLineDash([]);
        const s = arc.ph % 1;
        const sx = (1 - s) * (1 - s) * x0 + 2 * (1 - s) * s * cx + s * s * x1;
        const sy = (1 - s) * (1 - s) * y0 + 2 * (1 - s) * s * cy + s * s * y1;
        fg.fillStyle = '#ffe9a8';
        fg.beginPath(); fg.arc(sx, sy, 3.2, 0, 7); fg.fill();
        // crisp badge pinned to the bezier apex
        const ax = 0.25 * x0 + 0.5 * cx + 0.25 * x1;
        const ay = 0.25 * y0 + 0.5 * cy + 0.25 * y1;
        const label = `PAYS ${arc.label}`;
        fg.font = 'bold 13px Georgia, serif';
        const tw = fg.measureText(label).width;
        fg.shadowBlur = 0;
        fg.fillStyle = 'rgba(20,11,7,.94)';
        fg.beginPath();
        if (fg.roundRect) fg.roundRect(ax - tw / 2 - 7, ay - 17, tw + 14, 15, 7);
        else fg.rect(ax - tw / 2 - 7, ay - 17, tw + 14, 15);
        fg.fill();
        fg.strokeStyle = '#d9a93c'; fg.lineWidth = 1.2;
        fg.stroke();
        fg.fillStyle = '#f3cf6b'; fg.textAlign = 'center';
        fg.fillText(label, ax, ay - 6);
        fg.restore();
      }
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt * 60;
    drawBg(); drawFg(dt);
    raf = requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);
  raf = requestAnimationFrame(frame);

  // client-space (x,y,rect) -> canvas-local, so centered desktop stages work
  const loc = (x, y) => {
    const r = fgCanvas.getBoundingClientRect();
    const kx = W / r.width, ky = H / r.height;
    return { x: (x - r.left) * kx, y: (y - r.top) * ky };
  };
  const locRect = (r) => {
    const c = fgCanvas.getBoundingClientRect();
    const kx = W / c.width, ky = H / c.height;
    return { x: (r.x - c.left) * kx, y: (r.y - c.top) * ky, width: r.width * kx, height: r.height * ky };
  };

  return {
    setCandleLevel(v) { candleLevel = Math.max(0, Math.min(1, v)); },
    setTension(v) { tension = Math.max(0, Math.min(1, v)); },
    setDawn(v) { dawn = !!v; },
    flyCoins(fr, tr, count, onArrive) {
      if (reduce()) { if (onArrive) onArrive(); return; }
      const fromRect = locRect(fr), toRect = locRect(tr);
      for (let i = 0; i < count; i++) {
        spawn({
          type: 'coin', t: 0, dur: 0.55 + Math.random() * 0.4, age: -i * 0.06, life: 2,
          x0: fromRect.x + fromRect.width / 2, y0: fromRect.y + fromRect.height / 2,
          x1: toRect.x + toRect.width / 2, y1: toRect.y + toRect.height / 2,
          arc: 60 + Math.random() * 60, rot: Math.random() * 3,
          onArrive: i === count - 1 ? onArrive : null,
          done: null,
        });
      }
    },
    waxShatter(cx, cy, count = 14) {
      const { x, y } = loc(cx, cy);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 160;
        spawn({ type: 'shard', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, rot: Math.random() * 6, rv: -8 + Math.random() * 16, s: 2.5 + Math.random() * 4, color: Math.random() < 0.7 ? '#b92c22' : '#e8bb48', age: 0, life: 0.9 + Math.random() * 0.4 });
        if (i % 4 === 0) spawn({ type: 'spark', x, y, vx: Math.cos(a) * v * 1.4, vy: Math.sin(a) * v - 60, age: 0, life: 0.5 });
      }
    },
    stampRing(cx, cy, color = '#e8bb48') {
      const { x, y } = loc(cx, cy);
      spawn({ type: 'ring', x, y, r0: 4, r1: 54, color, age: 0, life: 0.55 });
      spawn({ type: 'ring', x, y, r0: 2, r1: 30, color, age: -0.08, life: 0.55 });
    },
    smokePuff(cx, cy) {
      const { x, y } = loc(cx, cy);
      for (let i = 0; i < 6; i++) {
        spawn({ type: 'smoke', x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 6, r: 3 + Math.random() * 4, ph: Math.random() * 6, age: -i * 0.07, life: 1.4 + Math.random() * 0.5 });
      }
    },
    floatText(cx, cy, text, tone = 'good') {
      if (reduce()) return;
      const { x, y } = loc(cx, cy);
      parts.push({ type: 'text', x, y, text: String(text), tone, age: 0, life: 1.15 });
    },
    setCandleLight(clientX, clientY, active) {
      const p = loc(clientX, clientY);
      candle.tx = p.x; candle.ty = p.y;
      if (candle.glow < 0.01) { candle.x = p.x; candle.y = p.y; }
      candle.active = !!active;
    },
    setSecondPriceArc(fromEl, toEl, label) {
      arc = { from: fromEl, to: toEl, label: String(label), ph: 0 };
    },
    clearSecondPriceArc() { arc = null; },
    destroy() { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); },
    resize,
  };
}
