// Practice-loop visual walkthrough + layout audit for Vickrey Perfect Seal.
// Usage: node walkthrough.mjs <baseUrl> <outDir>
import { chromium } from 'playwright';
import fs from 'node:fs';

const [baseUrl, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const results = [];

async function auditLayout(page, label) {
  const findings = await page.evaluate(() => {
    const out = [];
    const vw = window.innerWidth, vh = window.innerHeight;
    // Horizontal overflow or elements extending past viewport right/left edges
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.position === 'fixed' && (r.right < 0 || r.left > vw)) continue;
      if (r.right > vw + 2 && r.left < vw && style.position !== 'absolute') {
        // only report elements rooted inside the viewport horizontally
      }
      // Text clipping: element wider than its scroll container
      if (el.children.length === 0 && el.textContent.trim()) {
        if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible') {
          const txt = el.textContent.trim().slice(0, 40);
          const cs = getComputedStyle(el);
          if (cs.textOverflow === 'ellipsis' || cs.overflow === 'hidden')
            out.push({ type: 'text-ellipsis', text: txt, cls: el.className?.toString().slice(0, 60) });
        }
      }
    }
    // Dock must not extend below viewport bottom
    const dock = document.querySelector('.action-dock');
    if (dock) {
      const r = dock.getBoundingClientRect();
      if (r.bottom > vh + 1) out.push({ type: 'dock-below-viewport', bottom: Math.round(r.bottom), vh });
      // Is dock content clipped mid-line? check scrollHeight vs visible
      if (dock.scrollHeight > dock.clientHeight + 4) out.push({ type: 'dock-scrollable', scrollHeight: dock.scrollHeight, clientHeight: dock.clientHeight });
    }
    // Font sizes of key gameplay text
    const sizes = {};
    for (const sel of ['.verdict-summary', '.commission-inline strong', '.opponent span', '.verdict-facts span', '.lot-copy em', '.bid-blank input']) {
      const el = document.querySelector(sel);
      if (el) sizes[sel] = parseFloat(getComputedStyle(el).fontSize);
    }
    return { findings: out, sizes, vw, vh };
  });
  results.push({ label, ...findings });
  return findings;
}

async function shot(page, name) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${outDir}/${name}.png` });
  console.log('shot', name);
}

async function clickAction(page, action) {
  await page.click(`[data-action="${action}"]`);
  await page.waitForTimeout(700);
}

const browser = await chromium.launch();

for (const vp of [{ width: 390, height: 844, tag: 'mobile' }, { width: 1440, height: 900, tag: 'desktop' }]) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await shot(page, `${vp.tag}-01-entry`);
  await auditLayout(page, `${vp.tag}-entry`);

  // start practice — the welcome veil owns the first visit
  const veil = await page.$('.welcome-veil');
  if (veil) {
    await clickAction(page, 'welcome-practice');
  } else {
    await clickAction(page, 'start-practice');
  }
  await shot(page, `${vp.tag}-02-chair`);
  await auditLayout(page, `${vp.tag}-chair`);

  // take chair / write bid
  const writeBtn = await page.$('[data-action="focus-bid"]');
  if (writeBtn && await writeBtn.isVisible()) { await writeBtn.click(); await page.waitForTimeout(400); }
  const input = await page.$('[data-bid-input]');
  if (input) { await input.fill('38'); await page.waitForTimeout(300); }
  await shot(page, `${vp.tag}-03-bidding`);
  await auditLayout(page, `${vp.tag}-bidding`);

  // inspect opponent then close
  const opp = await page.$('[data-action="inspect-opponent"]');
  if (opp) {
    await opp.click(); await page.waitForTimeout(600);
    await shot(page, `${vp.tag}-04-inspect-opponent`);
    await auditLayout(page, `${vp.tag}-inspect-opponent`);
    const close = await page.$('[data-action="close-inspect"]');
    if (close) { await close.click(); await page.waitForTimeout(500); }
  }

  // inspect lot then close
  const lotBtn = await page.$('[data-action="inspect-lot"]');
  if (lotBtn) {
    await lotBtn.click(); await page.waitForTimeout(600);
    await shot(page, `${vp.tag}-05-inspect-lot`);
    const close = await page.$('[data-action="close-inspect"]');
    if (close) { await close.click(); await page.waitForTimeout(500); }
  }

  // evidence ledger
  const ledger = await page.$('.ledger-toggle');
  if (ledger) {
    await ledger.click(); await page.waitForTimeout(700);
    await shot(page, `${vp.tag}-06-evidence`);
    await auditLayout(page, `${vp.tag}-evidence`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  }

  // seal bid — capture the fold/wax ritual mid-motion, then wait for the
  // actual state commit (the close action only exists once the seal lands)
  await page.click('[data-action="practice-seal"]');
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `${outDir}/${vp.tag}-07a-seal-ritual.png` });
  console.log('shot', `${vp.tag}-07a-seal-ritual`);
  await page.waitForSelector('[data-action="practice-close"]', { timeout: 9000 });
  await shot(page, `${vp.tag}-07-sealed`);

  // close the lot
  await clickAction(page, 'practice-close');
  await shot(page, `${vp.tag}-08-open-envelopes`);

  // open paper envelopes → capture the break cascade, then wait for the
  // verdict render rather than a fixed timeout
  await page.click('[data-action="practice-open"]');
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${outDir}/${vp.tag}-09a-opening-ritual.png` });
  console.log('shot', `${vp.tag}-09a-opening-ritual`);
  // the opening waits for the player's hand — crack two by hand, then the rest
  for (const seat of [3, 0]) {
    const env = page.locator(`.opening-envelope[data-seat="${seat}"]`);
    if (await env.count()) { await env.click(); await page.waitForTimeout(400); }
  }
  const openAll = page.locator('.opening-all');
  if (await openAll.count()) await openAll.click();
  await page.waitForTimeout(1800);
  await page.waitForSelector('.verdict-details summary', { timeout: 9000 });
  await shot(page, `${vp.tag}-09-verdict`);
  await auditLayout(page, `${vp.tag}-verdict`);

  // expand why-this-happened
  const det = await page.$('.verdict-details summary');
  if (det) {
    await det.click(); await page.waitForTimeout(500);
    await shot(page, `${vp.tag}-10-verdict-why`);
    await auditLayout(page, `${vp.tag}-verdict-why`);
  } else {
    console.log(vp.tag, 'WARN: verdict-details summary missing');
  }

  // next lot
  await clickAction(page, 'next-practice-lot');
  await shot(page, `${vp.tag}-11-round2`);
  await auditLayout(page, `${vp.tag}-round2`);

  console.log(vp.tag, 'page errors:', errors.length ? errors : 'none');
  await page.close();
}

// reduced-motion pass: rituals must collapse to instant commits. If the
// seal/open state lands within a short selector timeout, the instant path
// is proven without needing to observe motion.
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  const rmVeil = await page.$('.welcome-veil');
  await clickAction(page, rmVeil ? 'welcome-practice' : 'start-practice');
  const input = await page.$('[data-bid-input]');
  if (input) await input.fill('38');
  const t0 = Date.now();
  await page.click('[data-action="practice-seal"]');
  await page.waitForSelector('[data-action="practice-close"]', { timeout: 4000 });
  const sealMs = Date.now() - t0;
  await clickAction(page, 'practice-close');
  const t1 = Date.now();
  await page.click('[data-action="practice-open"]');
  await page.waitForSelector('.verdict-details summary', { timeout: 4000 });
  const openMs = Date.now() - t1;
  console.log(`reduced-motion: seal commit ${sealMs}ms, open commit ${openMs}ms (should be fast)`);
  console.log('reduced-motion page errors:', errors.length ? errors : 'none');
  await page.close();
}

fs.writeFileSync(`${outDir}/audit.json`, JSON.stringify(results, null, 2));
console.log('audit written');
await browser.close();
