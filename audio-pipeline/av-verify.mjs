// Audio functional verification + favicon/OG asset capture.
import { chromium } from 'playwright';
import fs from 'node:fs';

const base = process.argv[2] || 'http://127.0.0.1:5199';
const out = process.argv[3] || '/tmp/av-shots';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch();

// ---------- 1. favicon rasterization ----------
{
  const page = await browser.newPage();
  const svg = fs.readFileSync('/tmp/proj/web3/public/favicon.svg', 'utf8');
  for (const size of [32, 180, 512]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body>`);
    const name = size === 180 ? 'apple-touch-icon.png' : size === 32 ? 'favicon-32.png' : 'favicon-512.png';
    await page.screenshot({ path: `${out}/${name}`, omitBackground: size !== 180 });
    console.log('favicon rendered:', name);
  }
  // 16px is just a downscale of 32 — browsers handle it; but ship favicon-16 too
  await page.setViewportSize({ width: 16, height: 16 });
  await page.setContent(`<body style="margin:0">${svg.replace('<svg ', '<svg width="16" height="16" ')}</body>`);
  await page.screenshot({ path: `${out}/favicon-16.png`, omitBackground: true });
  console.log('favicon rendered: favicon-16.png');
  await page.close();
}

// ---------- 2. audio functional verification ----------
const errors = [];
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (err) => errors.push('pageerror: ' + err.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push('console: ' + msg.text().slice(0, 140)); });
  await page.goto(base, { waitUntil: 'networkidle' });

  // audio asset availability
  const assets = await page.evaluate(async () => {
    const names = ['table-ambient', 'wax-crack', 'wax-press', 'paper-fold', 'envelope-flutter', 'donna-worth', 'veridio-price', 'gobbo-knife'];
    const out = {};
    for (const n of names) {
      const r = await fetch(`/audio/${n}.mp3`, { method: 'HEAD' }).catch(() => null);
      out[n] = r ? r.status : 'fail';
    }
    return out;
  });
  console.log('asset statuses:', JSON.stringify(assets));

  const before = await page.evaluate(() => window.__vickrey.audioDebug());
  console.log('before entry:', JSON.stringify(before));

  await page.click('[data-action="start-practice"]');
  await page.waitForTimeout(2500);
  const afterEntry = await page.evaluate(() => window.__vickrey.audioDebug());
  console.log('after entry:', JSON.stringify(afterEntry));

  // play a full round: bid, seal, close, open
  const input = page.locator('input[type="number"], input[inputmode="numeric"]').first();
  await input.fill('55');
  await page.click('[data-action="practice-seal"]');
  await page.waitForTimeout(2600); // paper ritual ~2.2s
  const midRitual = await page.evaluate(() => window.__vickrey.audioDebug());
  console.log('after seal ritual:', JSON.stringify(midRitual));

  await page.click('[data-action="practice-close"]', { timeout: 8000 }).catch(e => errors.push('close click: ' + e.message.slice(0, 80)));
  await page.waitForTimeout(800);
  await page.click('[data-action="practice-open"]', { timeout: 8000 }).catch(e => errors.push('open click: ' + e.message.slice(0, 80)));
  await page.waitForTimeout(1500);
  const midOpen = await page.evaluate(() => window.__vickrey.audioDebug());
  console.log('mid opening:', JSON.stringify(midOpen));
  await page.waitForTimeout(6500); // ritual + voice sequence
  const afterOpen = await page.evaluate(() => window.__vickrey.audioDebug());
  console.log('after opening+voice:', JSON.stringify(afterOpen));

  // mute toggle round-trip
  await page.click('[data-action="toggle-mute"]');
  await page.waitForTimeout(300);
  const muted = await page.evaluate(() => window.__vickrey.audioDebug());
  console.log('after mute:', JSON.stringify(muted));
  await page.click('[data-action="toggle-mute"]');
  await page.waitForTimeout(300);
  const unmuted = await page.evaluate(() => window.__vickrey.audioDebug());
  console.log('after unmute:', JSON.stringify(unmuted));

  await page.close();
}

// ---------- 3. OG image composition ----------
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  page.on('pageerror', (err) => errors.push('og pageerror: ' + err.message));
  await page.goto(base, { waitUntil: 'networkidle' });
  // enter practice so the OG shows the live table, not the lobby
  await page.click('[data-action="start-practice"]');
  await page.waitForTimeout(3200);
  // hide interactive chrome so the scene reads as pure atmosphere
  await page.addStyleTag({ content: `.action-dock, .evidence-toggle, .mute-toggle, .chain-pill, .contract-seal, .rule-placard { display: none !important; }` });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/og-scene.png` });
  console.log('og scene captured');
  await page.close();

  // compose brand overlay pass
  const page2 = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const imgB64 = fs.readFileSync(`${out}/og-scene.png`).toString('base64');
  await page2.setContent(`<!doctype html><html><head><link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&display=swap" rel="stylesheet"><style>
    body { margin: 0; width: 1200px; height: 630px; position: relative; overflow: hidden; font-family: 'Cormorant Garamond', serif; }
    .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .scrim { position: absolute; inset: 0; background: linear-gradient(to top, rgba(10,4,3,0.88) 0%, rgba(10,4,3,0.25) 34%, rgba(10,4,3,0) 55%); }
    .brand { position: absolute; left: 56px; bottom: 44px; color: #f2ddb2; }
    .brand h1 { margin: 0; font-size: 64px; font-weight: 700; letter-spacing: 0.06em; line-height: 1; }
    .brand h1 small { font-size: 30px; font-weight: 500; letter-spacing: 0.12em; color: rgba(232,201,150,0.85); display: block; margin-top: 8px; }
    .brand p { margin: 14px 0 0; font-size: 24px; font-weight: 500; color: rgba(240,222,190,0.92); letter-spacing: 0.04em; }
    .seal { position: absolute; right: 56px; bottom: 44px; width: 108px; height: 108px; }
  </style></head><body>
    <img class="bg" src="data:image/png;base64,${imgB64}" />
    <div class="scrim"></div>
    <div class="brand"><h1>VICKREY<small>THE PERFECT SEAL</small></h1><p>Write one number in secret. Highest wins, pays second price — the losing envelopes never open.</p></div>
    <img class="seal" src="data:image/svg+xml;base64,${fs.readFileSync('/tmp/proj/web3/public/favicon.svg').toString('base64')}" />
  </body></html>`);
  await page2.waitForTimeout(1400);
  await page2.screenshot({ path: `${out}/og.png` });
  console.log('og composed');
  await page2.close();
}

console.log('errors:', errors.length ? errors.join(' | ') : 'none');
await browser.close();
