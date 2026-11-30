// VICKREY — phantom damped virtual camera for the tabletop .world layer.
// Pans, zooms, Dutch-tilts and trauma-shakes while the candelabra bar and
// purse bar stay rock-steady HUD anchors. Honors prefers-reduced-motion.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const reduce = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createCamera(worldEl) {
  const cur = { x: 0, y: 0, zoom: 1, tilt: 0 };
  const tgt = { x: 0, y: 0, zoom: 1, tilt: 0 };
  let trauma = 0;
  let hitStopUntil = 0;
  let speed = 8.5;
  let t = 0;
  let frozen = false;

  const stageRect = () => worldEl.parentElement.getBoundingClientRect();

  return {
    focusEl(el, { zoom = 1.2, tilt = 0, yOffset = 0, speed: sp = 8.5 } = {}) {
      const er = el.getBoundingClientRect();
      const sr = stageRect();
      // convert visual px to layout px under CSS zoom / forced device scale
      const k = worldEl.parentElement.clientWidth / sr.width || 1;
      const ecx = er.x + er.width / 2;
      const ecy = er.y + er.height / 2;
      const scx = sr.x + sr.width / 2;
      const scy = sr.y + sr.height / 2 + yOffset;
      // convert the screen-space gap back into world space so re-focusing
      // while already zoomed never drifts
      tgt.x = clamp(k * (scx - ecx) / cur.zoom + cur.x, -110, 110);
      tgt.y = clamp(k * (scy - ecy) / cur.zoom + cur.y, -110, 110);
      tgt.zoom = clamp(zoom, 1, 1.5);
      tgt.tilt = tilt;
      speed = sp;
    },
    parallax(nx, ny) {
      tgt.x = -nx * 7;
      tgt.y = -ny * 5;
      tgt.tilt = nx * 0.65;
      tgt.zoom = 1;
      speed = 6;
    },
    reset(sp = 7) {
      tgt.x = 0; tgt.y = 0; tgt.zoom = 1; tgt.tilt = 0;
      speed = sp;
    },
    kick(amount = 0.65, hitStopMs = 0) {
      trauma = Math.min(1, trauma + amount);
      if (hitStopMs > 0) hitStopUntil = performance.now() + hitStopMs;
    },
    getState() {
      return { zoom: cur.zoom, tilt: cur.tilt, trauma, frozen };
    },
    tick(dt, now) {
      t += dt;
      if (now < hitStopUntil) { frozen = true; return true; }
      frozen = false;
      const k = 1 - Math.exp(-speed * dt);
      cur.x += (tgt.x - cur.x) * k;
      cur.y += (tgt.y - cur.y) * k;
      cur.zoom += (tgt.zoom - cur.zoom) * k;
      cur.tilt += (tgt.tilt - cur.tilt) * k;
      trauma = Math.max(0, trauma - dt * 1.5);
      if (reduce()) { worldEl.style.transform = ''; return false; }
      const tq = trauma * trauma;
      const jx = tq * Math.sin(t * 61.7) * 9 + tq * Math.sin(t * 143.3) * 4;
      const jy = tq * Math.cos(t * 53.1) * 8;
      const jr = cur.tilt + tq * Math.sin(t * 47.9) * 1.1;
      worldEl.style.transform =
        `translate3d(${cur.x.toFixed(2)}px,${cur.y.toFixed(2)}px,0) scale(${cur.zoom.toFixed(4)}) rotate(${jr.toFixed(3)}deg)`;
      return false;
    },
  };
}
