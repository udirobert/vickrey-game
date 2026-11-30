import { chromium } from 'playwright-core';
import fs from 'fs';

const EXE = '/Users/udingethe/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: EXE });
const ctx = await browser.newContext({
  viewport: { width: 720, height: 1556 },
  recordVideo: { dir: '/tmp/vkrec/raw8', size: { width: 720, height: 1556 } },
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
await page.addInitScript(() => {
  const inject = () => {
    const st = document.createElement('style');
    st.textContent = 'html { zoom: 2 !important; } html, body, #app, .stage { width: 360px !important; max-width: 360px !important; height: 778px !important; min-height: 778px !important; }';
    (document.head || document.documentElement).appendChild(st);
  };
  if (document.head || document.documentElement) inject();
  new MutationObserver((m, o) => { inject(); o.disconnect(); }).observe(document, { childList: true });
  document.addEventListener('DOMContentLoaded', inject);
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

// S2: lot 1 seal — rule line readable, nudge bid up, drag to lion
await page.waitForSelector('#player-env');
beat('seal_shown');
await wait(2200); // rule line on screen
await tap('.bid-dial .dial-btn[data-d="1"]');
await wait(300);
await tap('.bid-dial .dial-btn[data-d="1"]');
await wait(600);
beat('lion_drag');
const lb = await page.locator('#lion').boundingBox();
const eb = await page.locator('#player-env').boundingBox();
await elDrag('#player-env',
  { x: eb.x + eb.width / 2, y: Math.min(eb.y + eb.height * 0.3, 1540) },
  { x: lb.x + lb.width / 2, y: lb.y + lb.height * 0.8 }, 20, 750);
await wait(800);

// S3: lot 1 tells — gobbo crack-pulse + coach legend, then accuse
await page.waitForSelector('.tell-envs .rival-env', { timeout: 8000 });
beat('tells_shown');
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
await wait(2100);

// S5: straight to lot 2 tells — hook legend + whisper on count
beat('next_lot');
await tap('#dock .btn');
await page.waitForSelector('#player-env', { timeout: 6000 });
await wait(250);
await tap('#dock .btn');
await page.waitForSelector('.tell-envs .rival-env', { timeout: 8000 });
beat('lot2_shown');
await wait(1700);
beat('whisper');
await tap('.whisper-chip[data-id="count"]');
await wait(900);

// S6: forge the Count — smooth melt
beat('forge_open');
await tap('#forge-env');
await page.waitForSelector('.forge-station');
await wait(500);
await tap('.forge-chip[data-id="count"]');
await wait(400);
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
await wait(1500); // verdict + FORGED tile

// S7: reveal -> settle "Nobody saw"
beat('bell2');
await tap('.bell-btn');
await page.waitForSelector('.settle-card', { timeout: 20000 });
beat('settle2');
await wait(2200);
beat('end');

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
if (audioB64) fs.writeFileSync('/tmp/vkrec/raw8_audio.webm', Buffer.from(audioB64, 'base64'));
const tEnd = Date.now();
const vidPath = await page.video().path();
try { await Promise.race([ctx.close(), new Promise(r => setTimeout(r, 120000))]); } catch {}
try { await Promise.race([browser.close(), new Promise(r => setTimeout(r, 15000))]); } catch {}
try { browser.process()?.kill('SIGKILL'); } catch {}
try { fs.renameSync(vidPath, '/tmp/vkrec/raw8_video.webm'); } catch (e) { try { fs.copyFileSync(vidPath, '/tmp/vkrec/raw8_video.webm'); } catch {} }
console.log(JSON.stringify({ beats, errors, vid: fs.existsSync('/tmp/vkrec/raw8_video.webm'), audioBytes: audioB64 ? fs.statSync('/tmp/vkrec/raw8_audio.webm').size : 0, totalMs: tEnd - tStart }));
