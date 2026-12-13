// Clerk runtime-voice QC — runs against production (or any URL).
// Verifies the layered fallback design end-to-end in a real browser:
//
//   pass A (live):   sign the book -> request hits /api/clerk-voice ->
//                    playback of the LIVE personalized clip (clerk-signed-live)
//   pass B (fallback): /api/clerk-voice intercepted+aborted -> same signing
//                    plays the PREBAKED generic clip (clerk-signed-generic)
//   pass C (returning): seeded career -> entering the room fires the
//                    returning greeting exactly once
//
// usage: node clerk-voice-qc.mjs [baseUrl]
import { chromium } from 'playwright';

const BASE = process.argv[2] || 'https://vickrey-perfect-seal.snapflip.workers.dev';
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
};

async function playEvening(page, { blockVoiceApi }) {
  const speechEvents = [];
  const apiCalls = [];
  await page.addInitScript(() => {
    window.__speech = [];
    window.addEventListener('vickrey-speech', (e) => {
      if (e.detail?.active) window.__speech.push(e.detail.clip);
    });
  });
  if (blockVoiceApi) {
    await page.route('**/api/clerk-voice*', (route) => route.abort());
  }
  page.on('request', (r) => { if (r.url().includes('/api/clerk-voice')) apiCalls.push(r.url()); });
  page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));

  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  // enter practice via the welcome veil
  const practiceBtn = page.locator('[data-action="welcome-practice"]');
  if (await practiceBtn.isVisible().catch(() => false)) {
    await practiceBtn.click();
  } else {
    await page.locator('[data-action="start-practice"]').first().click();
  }
  await page.waitForTimeout(1500);

  // three lots: bid, seal, close (two beats), open every envelope
  for (let round = 0; round < 3; round++) {
    await page.waitForSelector('[data-bid-input]', { timeout: 15000 });
    await page.fill('[data-bid-input]', String(30 + round * 7));
    await page.click('[data-action="practice-seal"]');
    // interlude — call the close straight away
    await page.waitForSelector('[data-action="practice-close"]', { timeout: 15000 });
    await page.click('[data-action="practice-close"]');
    // second beat — open them
    await page.waitForSelector('[data-action="practice-open"]', { timeout: 15000 });
    await page.click('[data-action="practice-open"]');
    // the opening overlay: crack every awaiting envelope (or use open-all)
    for (let crack = 0; crack < 8; crack++) {
      const done = await page.locator('[data-action="next-practice-lot"], [data-action="evening-close"]').first().isVisible().catch(() => false);
      if (done) break;
      const allBtn = page.locator('.opening-all');
      if (await allBtn.isVisible().catch(() => false)) {
        await allBtn.click().catch(() => {});
        await page.waitForTimeout(2500);
        continue;
      }
      const env = page.locator('.ritual-opening .opening-envelope.is-awaiting').first();
      if (await env.isVisible().catch(() => false)) {
        await env.click().catch(() => {});
        await page.waitForTimeout(1200);
      } else {
        await page.waitForTimeout(1200);
      }
    }
    // advance
    const next = page.locator('[data-action="next-practice-lot"]');
    if (await next.isVisible().catch(() => false)) {
      await next.click();
      await page.waitForTimeout(1500);
    } else {
      const close = page.locator('[data-action="evening-close"]');
      await close.waitFor({ timeout: 15000 });
      await close.click();
      await page.waitForTimeout(1500);
    }
  }

  // the career book — sign it
  await page.waitForSelector('[data-name-input]', { timeout: 15000 });
  await page.fill('[data-name-input]', 'Papa Jimjams');
  await page.click('[data-action="sign-name"]');
  // live generation takes ~2s upstream; give it room to land and play out
  await page.waitForTimeout(9000);

  const speech = await page.evaluate(() => window.__speech);
  speechEvents.push(...speech);
  return { speechEvents, apiCalls };
}

async function passA() {
  const browser = await chromium.launch();
  const page = await (await browser.newContext()).newPage();
  const { speechEvents, apiCalls } = await playEvening(page, { blockVoiceApi: false });
  check('A1 signing fires live voice request', apiCalls.some((u) => u.includes('beat=signed')), apiCalls[0] || 'no call');
  check('A2 live personalized clip plays', speechEvents.includes('clerk-signed-live'), speechEvents.join(',') || 'none');
  check('A3 generic fallback NOT needed when live is up', !speechEvents.includes('clerk-signed-generic'));
  await browser.close();
}

async function passB() {
  const browser = await chromium.launch();
  const page = await (await browser.newContext()).newPage();
  const { speechEvents } = await playEvening(page, { blockVoiceApi: true });
  check('B1 fallback prebaked clip plays when API down', speechEvents.includes('clerk-signed-generic'), speechEvents.join(',') || 'none');
  check('B2 no live clip when API down', !speechEvents.includes('clerk-signed-live'));
  await browser.close();
}

async function passC() {
  const browser = await chromium.launch();
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(() => {
    window.__speech = [];
    window.addEventListener('vickrey-speech', (e) => {
      if (e.detail?.active) window.__speech.push(e.detail.clip);
    });
  });
  const apiCalls = [];
  page.on('request', (r) => { if (r.url().includes('/api/clerk-voice')) apiCalls.push(r.url()); });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('vickrey-career-v1', JSON.stringify({
      name: 'Papa Jimjams', purse: 12, evenings: 2, lotsWon: 1, sealWins: 0,
      bestStreak: 2, profitableStreak: 2, cheatsStoodAgainstYou: 0, caughtRedHanded: 0,
    }));
    localStorage.setItem('vickrey-seated', '1');
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.locator('[data-action="start-practice"]').first().click();
  await page.waitForTimeout(6000);
  const speech = await page.evaluate(() => window.__speech);
  const returningCalls = apiCalls.filter((u) => u.includes('beat=returning'));
  check('C1 returning greeting prefetched/requested', returningCalls.length >= 1, `${returningCalls.length} calls`);
  check('C2 returning greeting plays live', speech.includes('clerk-returning-live'), speech.join(',') || 'none');
  check('C3 greeting fires exactly once per session', speech.filter((c) => c.startsWith('clerk-returning')).length <= 1);
  await browser.close();
}

try {
  await passA();
} catch (e) { check('pass A completed', false, e.message); }
try {
  await passB();
} catch (e) { check('pass B completed', false, e.message); }
try {
  await passC();
} catch (e) { check('pass C completed', false, e.message); }

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
