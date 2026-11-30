import { chromium } from 'playwright-core';
import fs from 'fs';

const NATIVE = true;
const TAG = 'n';
const STAGE = null;
const VIEW = { width: 1280, height: 720 };
const RAWV = `/tmp/vkrec/raw9${TAG}_video.webm`;
const RAWA = `/tmp/vkrec/raw9${TAG}_audio.webm`;

const EXE = '/Users/udingethe/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: EXE });
const ctx = await browser.newContext({
  viewport: VIEW,
  recordVideo: { dir: `/tmp/vkrec/raw9${TAG}`, size: VIEW },
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
await page.addInitScript(() => {
  Element.prototype.setPointerCapture = function () {};
  Element.prototype.releasePointerCapture = function () {};
});
const tStart = Date.now();
const wait = (ms) => page.waitForTimeout(ms);
const beats = [];
const beat = (n) => { beats.push([n, (Date.now() - tStart) / 1000]); console.log('BEAT', n, ((Date.now() - tStart) / 1000).toFixed(1)); };
const tap = async (sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  if (!el) return false;
  for (const t of ['pointerdown', 'pointerup', 'click']) {
    const Ev = t === 'click' ? MouseEvent : PointerEvent;
    el.dispatchEvent(new Ev(t, { bubbles: true, pointerId: 7 }));
  }
  return true;
}, sel);
const ctr = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const layoutChecks = [];
const assertLayout = async (name, sels) => {
  const r = await page.evaluate((sels) => {
    const out = { scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
      iw: window.innerWidth, ih: window.innerHeight, els: [] };
    for (const s of sels) {
      const el = document.querySelector(s);
      if (!el) { out.els.push({ s, missing: true }); continue; }
      const b = el.getBoundingClientRect();
      const fs = parseFloat(getComputedStyle(el).fontSize);
      out.els.push({ s, top: +b.top.toFixed(1), bottom: +b.bottom.toFixed(1), left: +b.left.toFixed(1), right: +b.right.toFixed(1), fontSize: fs,
        inside: b.top >= 0 && b.left >= 0 && b.bottom <= window.innerHeight + 0.5 && b.right <= window.innerWidth + 0.5 });
    }
    return out;
  }, sels);
  const ok = r.scrollW <= r.iw && r.scrollH <= r.ih && r.els.every(e => e.inside);
  layoutChecks.push({ name, ok, ...r });
  console.log('LAYOUT', name, ok ? 'OK' : 'FAIL', JSON.stringify(r));
  return r;
};
const elDrag = async (sel, from, to, steps, ms) => page.evaluate(async ({ s, from, to, steps, ms }) => {
  const el = document.querySelector(s);
  if (!el) return false;
  const PE = (t, x, y) => new PointerEvent(t, { bubbles: true, pointerId: 7, clientX: x, clientY: y });
  el.dispatchEvent(PE('pointerdown', from.x, from.y));
  for (let i = 1; i <= steps; i++) {
    el.dispatchEvent(PE('pointermove', from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps));
    await new Promise(r => setTimeout(r, ms / steps));
  }
  el.dispatchEvent(PE('pointerup', to.x, to.y));
  return true;
}, { s: sel, from, to, steps, ms });
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForSelector('.invite-env');
await page.evaluate(() => {
  window.__rec = { chunks: [], mr: null };
  document.addEventListener('pointerdown', () => {
    setTimeout(() => {
      try {
        const s = window.__audioTap();
        if (s) {
          window.__rec.mr = new MediaRecorder(s, { mimeType: 'audio/webm' });
          window.__rec.mr.ondataavailable = (e) => { if (e.data.size) window.__rec.chunks.push(e.data); };
          window.__rec.mr.start(200);
        }
      } catch (err) { window.__recErr = String(err); }
    }, 120);
  }, { once: true });
});

// S1: title
await wait(1500);
beat('invite_tap');
await tap('#invite-env');
await wait(1500);

// S2: lot 1 seal — rule line, nudge bid, lion drag
await page.waitForSelector('#player-env');
beat('seal_shown');
await assertLayout('seal', ['.rule-line', '#player-env', '#dial-track', '#lion']);
await wait(2200);
await tap('.bid-dial .dial-btn[data-d="1"]');
await wait(300);
await tap('.bid-dial .dial-btn[data-d="1"]');
await wait(600);
beat('lion_drag');
const lb = await page.locator('#lion').boundingBox();
const eb = await page.locator('#player-env').boundingBox();
await elDrag('#player-env',
  { x: eb.x + eb.width / 2, y: Math.min(eb.y + eb.height * 0.3, VIEW.height - 16) },
  { x: lb.x + lb.width / 2, y: lb.y + lb.height * 0.8 }, 20, 750);
await wait(800);

// S3: lot 1 tells — gobbo crack-pulse + coach, then accuse
await page.waitForSelector('.tell-envs .rival-env', { timeout: 8000 });
beat('tells_shown');
await assertLayout('tells1', ['.rival-env[data-id="gobbo"]', '.table-legend.coach', '.rival-env[data-id="count"]', '.rival-env[data-id="braggart"]']);
await wait(1900);
beat('accuse');
await tap('.rival-env[data-id="gobbo"]');
await wait(1300);

// S4: reveal ceremony + settle
beat('bell1');
await tap('.bell-btn');
await page.waitForSelector('.r-env', { timeout: 8000 });
await page.waitForSelector('.settle-card', { timeout: 20000 });
beat('settle1');
await assertLayout('settle1', ['.settle-card', '.settle-net', '.settle-why', '.settle-coach']);
await wait(2100);

// S5: lot 2 tells — hook legend, whisper on GOBBO, accuse gobbo
beat('next_lot');
await tap('#dock .btn');
await page.waitForSelector('#player-env', { timeout: 6000 });
await wait(250);
await tap('#dock .btn');
await page.waitForSelector('.tell-envs .rival-env', { timeout: 8000 });
beat('lot2_shown');
await assertLayout('tells2', ['.table-legend.hook', '.rival-env[data-id="gobbo"]', '#forge-env', '.whisper-chip[data-id="gobbo"]']);
await wait(1700);
beat('whisper');
await tap('.whisper-chip[data-id="gobbo"]');
await wait(900);
beat('accuse2');
await tap('.rival-env[data-id="gobbo"]');
await wait(900);

// S6: forge COUNT — deterministic clean melt
beat('forge_open');
await tap('#forge-env');
await page.waitForSelector('.forge-station');
await wait(500);
await tap('.forge-chip[data-id="count"]');
await wait(400);
await assertLayout('forge', ['.forge-station', '#melt-btn', '.forge-targets']);
await page.evaluate(() => { if (window.__vickrey.brain) window.__vickrey.brain.anyWatchingPlayer = () => false; });
const bm = await page.evaluate(() => parseFloat(document.querySelector('.forge-station').dataset.bandMin));
beat('melt_hold');
await page.evaluate(() => document.querySelector('#melt-btn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7 })));
const hT0 = Date.now();
while (Date.now() - hT0 < 6000) {
  const h = await page.evaluate(() => parseFloat(document.querySelector('.forge-station')?.dataset.heat ?? '1'));
  if (h >= bm + 0.08 || h >= 1) break;
  await wait(45);
}
await page.evaluate(() => document.querySelector('#melt-btn').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 })));
beat('melt_done');
await assertLayout('verdict', ['.forge-station', '.forge-verdict']);
await wait(1500);

// S7: bell -> keep reveal tail (gobbo VOID) -> settle
beat('bell2');
await tap('.bell-btn');
await page.waitForSelector('.settle-card', { timeout: 20000 });
beat('settle2');
await assertLayout('settle2', ['.settle-card', '.settle-net', '.settle-why', '.settle-coach']);
const settleText = await page.evaluate(() => document.querySelector('.settle-card')?.innerText || '');
await wait(2600);
beat('end');

console.log('SETTLE2:', JSON.stringify(settleText));

const audioB64 = await Promise.race([
  page.evaluate(() => new Promise((res) => {
    try {
      const parts = window.__rec && window.__rec.chunks || [];
      const mr = window.__rec && window.__rec.mr;
      const dump = () => {
        if (!parts.length) return res(null);
        const blob = new Blob(parts, { type: 'audio/webm' });
        const fr = new FileReader();
        fr.onload = () => res(fr.result.split(',')[1]);
        fr.onerror = () => res(null);
        fr.readAsDataURL(blob);
      };
      if (!mr || mr.state === 'inactive') return dump();
      mr.onstop = dump;
      mr.stop();
      setTimeout(dump, 4000);
      setTimeout(() => res(null), 9000);
    } catch (e) { res(null); }
  })),
  new Promise((res) => setTimeout(() => res(null), 15000)),
]);
if (audioB64) fs.writeFileSync(RAWA, Buffer.from(audioB64, 'base64'));
const tEnd = Date.now();
const vidPath = await page.video().path();
try { await Promise.race([ctx.close(), new Promise(r => setTimeout(r, 120000))]); } catch {}
try { await Promise.race([browser.close(), new Promise(r => setTimeout(r, 15000))]); } catch {}
try { browser.process()?.kill('SIGKILL'); } catch {}
try { fs.renameSync(vidPath, RAWV); } catch (e) { try { fs.copyFileSync(vidPath, RAWV); } catch {} }
console.log(JSON.stringify({ beats, errors, vid: fs.existsSync(RAWV), audioBytes: audioB64 ? fs.statSync(RAWA).size : 0, totalMs: tEnd - tStart }));
