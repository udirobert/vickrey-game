import { chromium } from 'playwright-core';
const EXE = '/Users/udingethe/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: EXE });
const ctx = await browser.newContext({ viewport: { width: 360, height: 778 } });
const page = await ctx.newPage();
const tap = async (sel) => {
  const l = page.locator(sel).first();
  await l.dispatchEvent('pointerdown', { pointerId: 7, bubbles: true });
  await l.dispatchEvent('pointerup', { pointerId: 7, bubbles: true });
  await l.dispatchEvent('click', { bubbles: true });
};
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForSelector('.invite-env');
await tap('.invite-env');
await page.waitForSelector('#player-env');
await tap('#dock .btn');
await page.waitForSelector('.tell-envs .rival-env');
await tap('#forge-env');
await page.waitForSelector('.forge-station');
// sample watched cadence for 12s
const samples = [];
for (let i = 0; i < 120; i++) {
  samples.push(await page.evaluate(() => document.querySelector('.forge-station').dataset.watched));
  await page.waitForTimeout(100);
}
// measure longest unwatched run
let cur = 0, best = 0;
for (const w of samples) { cur = w === '0' ? cur + 1 : 0; best = Math.max(best, cur); }
console.log('longest unwatched window:', best * 100, 'ms, watched ratio:', samples.filter(x => x === '1').length / samples.length);
await browser.close();
