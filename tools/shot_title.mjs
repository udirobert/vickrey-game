import { chromium } from 'playwright-core';
const EXE = '/Users/udingethe/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: EXE });
for (const [w, h] of [[360, 778], [667, 375], [375, 667]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } }); const page = await ctx.newPage();
  await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' }); await page.waitForSelector('.invite-env'); await page.waitForTimeout(500);
  const o = await page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth }));
  await page.screenshot({ path: `/tmp/vkconv/title_fix_${w}.png` }); console.log(w, h, JSON.stringify(o)); await ctx.close();
}
await browser.close();
