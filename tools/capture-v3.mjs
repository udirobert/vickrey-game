// V3 pitch capture driver — one segment per context, each independently
// re-runnable. Practice segments are driven through the real UI; the onchain
// rituals are staged through window.__vickrey.rituals (the same functions the
// chain flow itself triggers) over the disconnected Perfect Seal preview
// table. Audio is captured per-context from the game's own master stream via
// window.__audioTap().
//
// Usage: node capture-v3.mjs [segmentName|all] — outputs to /tmp/v3rec/
import { chromium } from 'playwright';
import fs from 'fs';

const BASE = process.env.CAPTURE_BASE || 'http://localhost:5199/';
const OUT = '/tmp/v3rec';
fs.mkdirSync(OUT, { recursive: true });
const VIEW = { width: 1920, height: 1080 };
const which = process.argv[2] || 'all';

let beats = [];
let t0 = 0;
const beat = (n) => { beats.push([n, (Date.now() - t0) / 1000]); console.log('BEAT', n, ((Date.now() - t0) / 1000).toFixed(1)); };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });

async function newSegPage(name) {
  const ctx = await browser.newContext({
    viewport: VIEW,
    recordVideo: { dir: `${OUT}/raw-${name}`, size: VIEW },
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.addInitScript(() => {
    Element.prototype.setPointerCapture = function () {};
    Element.prototype.releasePointerCapture = function () {};
    // start recording the game's master audio stream as soon as it exists —
    // poll, since the AudioContext may only appear after gestures
    const __startRec = () => {
      try {
        const s = window.__audioTap && window.__audioTap();
        if (s && s.getAudioTracks().length && !window.__rec?.mr) {
          window.__rec = { chunks: [], mr: null };
          window.__rec.mr = new MediaRecorder(s, { mimeType: 'audio/webm' });
          window.__rec.mr.ondataavailable = (e) => { if (e.data.size) window.__rec.chunks.push(e.data); };
          window.__rec.mr.start(200);
          return true;
        }
      } catch (err) { window.__recErr = String(err); }
      return false;
    };
    document.addEventListener('pointerdown', () => setTimeout(__startRec, 150));
    const __recPoll = setInterval(() => { if (__startRec()) clearInterval(__recPoll); }, 100);
  });
  return { ctx, page };
}

async function finishSeg(name, ctx, page) {
  const audioB64 = await Promise.race([
    page.evaluate(() => new Promise((res) => {
      try {
        const parts = window.__rec?.chunks || [];
        const mr = window.__rec?.mr;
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
        setTimeout(dump, 3500);
        setTimeout(() => res(null), 8000);
      } catch (e) { res(null); }
    })),
    new Promise((res) => setTimeout(() => res(null), 12000)),
  ]);
  if (audioB64) fs.writeFileSync(`${OUT}/${name}-audio.webm`, Buffer.from(audioB64, 'base64'));
  const vidPath = await page.video().path();
  try { await ctx.close(); } catch {}
  try { fs.renameSync(vidPath, `${OUT}/${name}-video.webm`); } catch { try { fs.copyFileSync(vidPath, `${OUT}/${name}-video.webm`); } catch {} }
  console.log('SEG_DONE', name, 'audio:', audioB64 ? 'yes' : 'NO');
}

const tap = async (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  if (!el) return false;
  for (const t of ['pointerdown', 'pointerup', 'click']) {
    const Ev = t === 'click' ? MouseEvent : PointerEvent;
    el.dispatchEvent(new Ev(t, { bubbles: true, pointerId: 7 }));
  }
  return true;
}, sel);

// slow human-ish typing into the bid field
async function typeBid(page, digits) {
  await page.click('[data-bid-input]');
  for (const d of String(digits)) {
    await page.keyboard.type(d, { delay: 0 });
    await page.waitForTimeout(750);
  }
}


// audio unlock for staged segments: the mute toggle path calls unlockAudio;
// two taps restore the mute state. Then start the ambient bed.
async function unlockStaged(page) {
  await tap(page, '[data-action="toggle-mute"]');
  await page.waitForTimeout(250);
  await tap(page, '[data-action="toggle-mute"]');
  await page.evaluate(() => {
    try { window.__vickrey.unlockAudio(); window.__vickrey.startAmbient(); } catch {}
  });
  await page.waitForTimeout(400);
}


async function openSeg(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    try { window.__vickrey.unlockAudio(); } catch {}
  });
}

const segments = {

  // ---- the hook plate: welcome modal, quiet room ----
  async '00-hook'(page) {
    await openSeg(page);
    await page.waitForSelector('.welcome-card');
    await page.waitForTimeout(2600); // fact rows finish their stagger
    beat('hook-settled');
    await page.waitForTimeout(4500);
  },

  // ---- practice entry: the room materializes ----
  async '01-entry'(page) {
    await openSeg(page);
    await page.waitForSelector('[data-action="welcome-practice"]');
    await page.waitForTimeout(800);
    beat('enter-tap');
    await tap(page, '[data-action="welcome-practice"]');
    await page.waitForSelector('[data-bid-input]', { timeout: 12000 });
    beat('table-ready');
    await page.waitForTimeout(3000);
  },

  // ---- typing the bid ----
  async '02-bidtype'(page) {
    await openSeg(page);
    await page.waitForSelector('[data-action="welcome-practice"]');
    await tap(page, '[data-action="welcome-practice"]');
    await page.waitForSelector('[data-bid-input]', { timeout: 12000 });
    await page.waitForTimeout(1500);
    beat('type-start');
    await typeBid(page, 52);
    beat('type-done');
    await page.waitForTimeout(3200); // a breath of consideration before committing
    beat('seal-tap');
    await tap(page, '[data-action="practice-seal"]');
    await page.waitForTimeout(6400); // the paper ritual plays out
    beat('seal-ritual-done');
  },

  // ---- the close: paper envelopes open, cracks cascade ----
  async '03-paperopen'(page) {
    await openSeg(page);
    await page.waitForSelector('[data-action="welcome-practice"]');
    await tap(page, '[data-action="welcome-practice"]');
    await page.waitForSelector('[data-bid-input]', { timeout: 12000 });
    await page.fill('[data-bid-input]', '52');
    await tap(page, '[data-action="practice-seal"]');
    // wait for the interlude, appreciate the stakes copy briefly
    await page.waitForSelector('[data-action="practice-close"]', { timeout: 15000 });
    beat('interlude');
    await page.waitForTimeout(2600);
    beat('close-tap');
    await tap(page, '[data-action="practice-close"]');
    await page.waitForSelector('[data-action="practice-open"]', { timeout: 15000 });
    await page.waitForTimeout(700);
    beat('open-tap');
    await tap(page, '[data-action="practice-open"]');
    await page.waitForTimeout(6500); // the cracks cascade
    beat('cracks-done');
  },

  // ---- the verdict: card + character voices ----
  async '04-verdict'(page) {
    await openSeg(page);
    await page.waitForSelector('[data-action="welcome-practice"]');
    await tap(page, '[data-action="welcome-practice"]');
    await page.waitForSelector('[data-bid-input]', { timeout: 12000 });
    await page.fill('[data-bid-input]', '52');
    await tap(page, '[data-action="practice-seal"]');
    await page.waitForSelector('[data-action="practice-close"]', { timeout: 15000 });
    await tap(page, '[data-action="practice-close"]');
    await page.waitForSelector('[data-action="practice-open"]', { timeout: 15000 });
    await tap(page, '[data-action="practice-open"]');
    // verdict card arrives after the opening ritual
    await page.waitForSelector('.verdict-document', { timeout: 20000 });
    beat('verdict-shown');
    await page.waitForTimeout(9000); // voices play out
    beat('voices-done');
  },

  // ---- staged onchain: digits become cipher ----
  async '05-cipher'(page) {
    await openSeg(page);
    await page.waitForSelector('[data-action="welcome-enter"]');
    await tap(page, '[data-action="welcome-enter"]');
    await page.waitForTimeout(900);
    await unlockStaged(page);
    await page.waitForTimeout(1800);
    beat('cipher-start');
    await page.evaluate(() => {
      window.__rit = window.__vickrey.rituals.startCipherRitual(72);
    });
    await page.waitForTimeout(2600); // scramble theatre
    beat('cipher-fold');
    await page.evaluate(async () => { await window.__rit.finish(); });
    await page.waitForTimeout(800);
    beat('cipher-done');
  },

  // ---- staged onchain: wax waits, signs, flies ----
  async '06-waxsign'(page) {
    await openSeg(page);
    await page.waitForSelector('[data-action="welcome-enter"]');
    await tap(page, '[data-action="welcome-enter"]');
    await page.waitForTimeout(900);
    await unlockStaged(page);
    await page.waitForTimeout(1800);
    beat('wax-waiting');
    await page.evaluate(() => {
      window.__wax = window.__vickrey.rituals.startWaxRitual();
    });
    await page.waitForTimeout(2400); // the pendant envelope waits
    beat('wax-signed');
    await page.evaluate(() => { window.__wax.signed(); });
    await page.waitForTimeout(1300);
    beat('wax-confirmed');
    await page.evaluate(async () => { await window.__wax.confirmed(); });
    await page.waitForTimeout(1000);
    beat('wax-done');
  },

  // ---- staged onchain: only one seal opens ----
  async '07-perfectopen'(page) {
    await openSeg(page);
    await page.waitForSelector('[data-action="welcome-enter"]');
    await tap(page, '[data-action="welcome-enter"]');
    await page.waitForTimeout(900);
    await unlockStaged(page);
    await page.waitForTimeout(1800);
    beat('perfect-start');
    await page.evaluate(() => {
      window.__po = window.__vickrey.rituals.playPerfectOpeningInteractive({
        seats: [{ name: 'Veridio' }, { name: 'Donna' }, { name: 'Gobbo' }, { name: 'You' }],
        winnerIndex: 3,
        secondPrice: 52,
      });
    });
    await page.waitForTimeout(1800);
    // try a losing seal first — the refusal line is the whole thesis
    beat('loser-try');
    await page.evaluate(() => {
      const el = document.querySelector('[data-seat="1"]');
      for (const t of ['pointerdown', 'pointerup', 'click']) {
        const Ev = t === 'click' ? MouseEvent : PointerEvent;
        el.dispatchEvent(new Ev(t, { bubbles: true, pointerId: 7 }));
      }
    });
    await page.waitForTimeout(2200);
    beat('winner-try');
    await page.evaluate(() => {
      const el = document.querySelector('[data-seat="3"]');
      for (const t of ['pointerdown', 'pointerup', 'click']) {
        const Ev = t === 'click' ? MouseEvent : PointerEvent;
        el.dispatchEvent(new Ev(t, { bubbles: true, pointerId: 7 }));
      }
    });
    await page.waitForTimeout(4500);
    beat('perfect-done');
  },

  // ---- the endcard plate: quiet candlelit table ----
  async '08-endcard'(page) {
    await openSeg(page);
    await page.waitForSelector('[data-action="welcome-enter"]');
    await tap(page, '[data-action="welcome-enter"]');
    await page.waitForTimeout(2500);
    beat('endcard-quiet');
    await page.waitForTimeout(15000);
  },
};

const names = which === 'all' ? Object.keys(segments) : [which];
for (const name of names) {
  if (!segments[name]) { console.log('UNKNOWN SEGMENT', name); continue; }
  t0 = Date.now();
  beats = [];
  console.log('SEG_START', name);
  const { ctx, page } = await newSegPage(name);
  try {
    await segments[name](page);
  } catch (err) {
    console.log('SEG_ERROR', name, err.message);
  }
  await finishSeg(name, ctx, page);
  fs.writeFileSync(`${OUT}/${name}-beats.json`, JSON.stringify(beats));
}

fs.writeFileSync(`${OUT}/beats.json`, JSON.stringify(beats, null, 1));
try { await browser.close(); } catch {}
console.log('CAPTURE_DONE');
