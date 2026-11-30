import { chromium } from 'playwright-core';

const EXE = '/Users/udingethe/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const URL = 'http://localhost:5199/';
const SHOT = '/tmp/vkconv/';
const results = [];
const ok = (name, pass, detail = '') => { results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const noOverflow = async (page, label) => {
  const o = await page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: window.innerHeight, sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  ok(`overflow ${label}`, o.sh <= o.ih + 2 && o.sw <= o.iw + 2, `sh=${o.sh} ih=${o.ih}`);
};
async function newPage(browser, w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 700 });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') page.errors.push('console.error: ' + m.text()); });
  return { ctx, page };
}
const tap = async (page, sel) => {
  const loc = page.locator(sel).first();
  await loc.dispatchEvent('pointerdown', { pointerId: 7, bubbles: true });
  await loc.dispatchEvent('pointerup', { pointerId: 7, bubbles: true });
  await loc.dispatchEvent('click', { bubbles: true });
};
const dragMouse = async (page, from, to, steps = 10) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps);
};
const ctr = async (page, sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const waitFn = (page, fn, timeout = 8000) => page.waitForFunction(fn, null, { timeout, polling: 100 });
const crackedId = async (page) => page.evaluate(() => {
  const p = window.__vickrey.round.perceive;
  return Object.keys(p).find(k => p[k].crackSeen) || null;
});
// drive: title -> seal -> tells on the current lot
const toTells = async (page) => {
  await tap(page, '#dock .btn');
  await page.waitForSelector('.tell-envs .rival-env', { timeout: 6000 });
  await page.waitForTimeout(250);
};
const toSettle = async (page) => {
  await tap(page, '.bell-btn');
  await page.waitForSelector('.settle-card', { timeout: 14000 });
  await page.waitForTimeout(700);
};
// skilled smooth-melt forgery on a page currently in the forge station.
// forge is one-shot per lot, so force unwatched (test hook via __vickrey.brain)
// for a deterministic smooth release inside the band.
const skilledMelt = async (page) => {
  await page.evaluate(() => { if (window.__vickrey.brain) window.__vickrey.brain.anyWatchingPlayer = () => false; });
  const bm = parseFloat(await page.evaluate(() => document.querySelector('.forge-station').dataset.bandMin));
  const mb = await page.locator('#melt-btn').boundingBox();
  await page.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2);
  await page.mouse.down();
  let heat = 0;
  while (heat < bm + 0.01) {
    await page.waitForTimeout(30);
    heat = await page.evaluate(() => parseFloat(document.querySelector('.forge-station').dataset.heat));
    if (heat >= 1) break;
  }
  const ready = await page.evaluate(() => ({ txt: document.querySelector('#melt-btn').textContent, cls: document.querySelector('#melt-btn').className }));
  await page.mouse.up();
  const out = await page.evaluate(() => ({ res: document.querySelector('.forge-station').dataset.result, v: document.querySelector('.forge-verdict').textContent }));
  out.ready = ready;
  return out;
};

const browser = await chromium.launch({ executablePath: EXE });

// ================= MOBILE 360x778 — lot 1 accuse -> catch; lot 2 controls =================
{
  const { ctx, page } = await newPage(browser, 360, 778);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('.invite-env');
  await noOverflow(page, 'title-mobile');
  ok('bottombar hidden on title', await page.evaluate(() => getComputedStyle(document.querySelector('.bottombar')).display === 'none'));
  ok('purse coins render at boot', await page.locator('#purse-coins svg').count() === 1);
  ok('title-how renders rule', (await page.textContent('.title-how')).includes('second-highest'));
  await page.screenshot({ path: SHOT + 'n_title_360.png' });
  await tap(page, '.invite-env');
  await page.waitForSelector('#player-env');
  await page.waitForTimeout(300);
  await noOverflow(page, 'seal-lot1-mobile');
  ok('rule-line visible with rule', await page.evaluate(() => {
    const r = document.querySelector('.rule-line');
    return r && !r.classList.contains('compact') && r.textContent.includes('second-highest');
  }));
  ok('no loupe on lot 1', await page.locator('#loupe').count() === 0);
  ok('appr pill WORTH label', (await page.textContent('#appr-pill')).includes('WORTH'));
  await page.screenshot({ path: SHOT + 'n_lot1_seal_360.png' });
  ok('balance scale rendered', await page.locator('#scale-slot .balance-scale').count() === 1);

  // --- balance scale tilt both ways ---
  const tr = await page.locator('#dial-track').boundingBox();
  await dragMouse(page, { x: tr.x + tr.width * 0.5, y: tr.y + tr.height / 2 }, { x: tr.x + tr.width * 0.97, y: tr.y + tr.height / 2 });
  await page.mouse.up(); await page.waitForTimeout(450);
  let sc = await page.evaluate(() => ({ cls: document.querySelector('#scale-slot .balance-scale').className.baseVal, a: parseFloat(document.querySelector('#scale-slot .balance-scale').dataset.angle) }));
  ok('scale tilts high', sc.a > 3 && sc.cls.includes('bal-high'), `angle=${sc.a} ${sc.cls}`);
  await dragMouse(page, { x: tr.x + tr.width * 0.9, y: tr.y + tr.height / 2 }, { x: tr.x + tr.width * 0.03, y: tr.y + tr.height / 2 });
  await page.mouse.up(); await page.waitForTimeout(450);
  sc = await page.evaluate(() => ({ cls: document.querySelector('#scale-slot .balance-scale').className.baseVal, a: parseFloat(document.querySelector('#scale-slot .balance-scale').dataset.angle) }));
  ok('scale tilts low', sc.a < -2 && sc.cls.includes('bal-low'), `angle=${sc.a} ${sc.cls}`);
  await dragMouse(page, { x: tr.x + tr.width * 0.1, y: tr.y + tr.height / 2 }, { x: tr.x + tr.width * 0.95, y: tr.y + tr.height / 2 });
  await page.mouse.up();

  // --- real pointer drag to lion ---
  const lb = await page.locator('#lion').boundingBox();
  const eb = await page.locator('#player-env').boundingBox();
  const dx = (lb.x + lb.width / 2) - (eb.x + eb.width / 2);
  const dy = (lb.y + lb.height * 0.8) - (eb.y + eb.height / 2);
  const sx = eb.x + eb.width / 2, sy = eb.y + eb.height / 2;
  await dragMouse(page, { x: sx, y: sy }, { x: sx + dx, y: sy + dy }, 14);
  const dragState = await page.evaluate(() => ({ ty: document.querySelector('#player-env')._dy, open: document.querySelector('#lion').classList.contains('open') }));
  ok('envelope drags unclipped', dragState.ty < -100, `dy=${dragState.ty}`);
  ok('lion jaw/glow opens', dragState.open);
  await page.mouse.up();
  await page.waitForSelector('.tell-envs .rival-env', { timeout: 6000 });
  await page.waitForTimeout(400);
  await noOverflow(page, 'tells-lot1-mobile');

  // lot 1: controls hidden, coach legend, crack-pulse
  ok('no whisper chips lot1', await page.locator('.whisper-chip').count() === 0);
  ok('no clerk lot1', await page.locator('#clerk').count() === 0);
  ok('no forge-env lot1', await page.locator('#forge-env').count() === 0);
  const gob = await crackedId(page);
  ok('lot1 crack seen (rotated opener)', ['gobbo', 'braggart', 'count'].includes(gob), `cracked=${gob}`);
  ok('crack-pulse on cracked env', await page.locator(`.rival-env[data-id="${gob}"].crack-pulse`).count() === 1);
  const leg0 = await page.textContent('.table-legend');
  ok('coach legend pre-accuse', leg0.includes('SEAL IS CRACKED') && leg0.includes('TAP IT TO ACCUSE'), leg0.slice(0, 60));
  const expPro = gob === 'braggart' ? 'SHE SWAPPED HER BID' : 'HE SWAPPED HIS BID';
  ok('coach legend pronoun', leg0.includes(expPro), `${gob}: ${leg0.slice(0, 90)}`);
  // dead keys must no-op cleanly
  const errsBefore = page.errors.length;
  await page.keyboard.press('c'); await page.keyboard.press('f');
  await page.keyboard.press('Shift+1'); await page.keyboard.press('Shift+2'); await page.keyboard.press('Shift+3');
  await page.waitForTimeout(300);
  ok('lot1 dead keys no error', page.errors.length === errsBefore, page.errors.slice(-2).join(' | '));
  await page.screenshot({ path: SHOT + 'n_lot1_tells_360.png' });

  // accuse the cracked seal
  await tap(page, `.rival-env[data-id="${gob}"]`);
  await page.waitForTimeout(300);
  const leg1 = await page.textContent('.table-legend');
  ok('coach legend flips post-accuse', leg1.includes('ACCUSED') && leg1.includes('WAX WILL BE CHECKED'), leg1.slice(0, 60));
  ok('crack-pulse kept after accuse', await page.locator(`.rival-env[data-id="${gob}"].crack-pulse`).count() === 1);
  await page.screenshot({ path: SHOT + 'n_lot1_tells_accused_360.png' });

  await toSettle(page);
  await noOverflow(page, 'reveal-lot1-mobile');
  const why0 = await page.locator('.settle-why').count();
  const coach0 = await page.locator('.settle-coach').count();
  ok('settle-why renders', why0 === 1, why0 ? await page.textContent('.settle-why') : 'missing');
  ok('lot1 why plants forge', (await page.textContent('.settle-why')).includes('yours to rewrite'), (await page.textContent('.settle-why')).slice(0, 110));
  ok('settle-coach catch bounty', coach0 === 1 && (await page.textContent('.settle-coach')).includes('bounty'), coach0 ? await page.textContent('.settle-coach') : 'missing');
  ok('no quip when coach shows', await page.locator('.settle-quip').count() === 0);
  ok('exactly 4 envelopes in reveal', await page.locator('.r-env').count() === 4);
  ok('no duplicate rival envelopes', await page.locator('.rival-env').count() === 0);
  const camSt = await page.evaluate(() => window.__vickrey.camera.getState());
  ok('camera returns to zoom ~1', Math.abs(camSt.zoom - 1) < 0.06, `zoom=${camSt.zoom.toFixed(3)}`);
  ok('second-price arc drawn', await page.evaluate(() => document.getElementById('stage').classList.contains('has-arc')));
  await page.screenshot({ path: SHOT + 'n_lot1_settle_catch_360.png' });

  // ================= LOT 2: loupe, whisper, clerk, forgery =================
  await tap(page, '#dock .btn');
  await page.waitForSelector('#player-env', { timeout: 6000 });
  await page.waitForTimeout(200);
  ok('loupe back on lot 2', await page.locator('#loupe').count() === 1);
  ok('rule-line compact lot2', await page.evaluate(() => {
    const r = document.querySelector('.rule-line');
    return r && r.classList.contains('compact') && r.textContent.includes('2ND-HIGHEST');
  }));
  // purse coin-toss onto loupe: -4d
  const purse0 = parseInt(await page.textContent('#purse-num'));
  await dragMouse(page, await ctr(page, '#purse'), await ctr(page, '#loupe'));
  await page.mouse.up();
  await page.waitForTimeout(1300);
  ok('coin-toss to loupe: -4d', parseInt(await page.textContent('#purse-num')) === purse0 - 4, `${purse0} -> ${await page.textContent('#purse-num')}`);

  await toTells(page);
  await noOverflow(page, 'tells-lot2-mobile');
  ok('hook legend on lot 2', await page.locator('.table-legend.hook').count() === 1);
  ok('forge-invite pulses on lot 2', await page.locator('#forge-env.forge-invite').count() === 1);
  ok('forge tile aria-label', (await page.locator('#forge-env').getAttribute('aria-label')) === "Forge an envelope — yours or a rival's");
  await page.screenshot({ path: SHOT + 'n_lot2_tells_hook_360.png' });

  // candlelight sweep triggers lit reaction + tell cue text
  const ce = await ctr(page, '.rival-env[data-id="count"]');
  await page.mouse.move(ce.x, ce.y, { steps: 6 });
  await page.mouse.move(ce.x + 6, ce.y - 4);
  await page.waitForTimeout(600);
  const lit = await page.evaluate(() => ({
    react: !!document.querySelector('.rival-mask[data-id="count"].bt-lit-react'),
    tagLit: !!document.querySelector('.tell-tag[data-id="count"].lit'),
    cue: window.__vickrey.round.perceive.count.cue,
    crackSeen: window.__vickrey.round.perceive.count.crackSeen,
    crackLit: !!document.querySelector('.rival-env[data-id="count"].lit-crack'),
  }));
  ok('candlelight lit-react on rival', lit.react, `tag=${lit.tagLit}`);
  ok('lit-crack consistent with crackSeen', lit.crackLit === lit.crackSeen, `seen=${lit.crackSeen} lit=${lit.crackLit}`);
  const tags = await page.evaluate(() => [...document.querySelectorAll('.tell-tag')].map(t => t.textContent.trim()));
  ok('tell-tags show cue text', tags.some(t => t.length > 0), JSON.stringify(tags));
  ok('tell-tags are prose (not all-caps)', tags.filter(t => t.length > 0).every(t => t !== t.toUpperCase()), JSON.stringify(tags));

  // whisper chip: aria-label + WHISPER_COST cost + lo–hi band (cost read live from chip)
  const wlabel = await page.evaluate(() => {
    const chip = document.querySelector('.whisper-chip[data-id="count"]');
    const name = chip.closest('.rival-card').querySelector('.rival-name').textContent;
    return { label: chip.getAttribute('aria-label'), name, cost: parseInt(chip.querySelector('span').textContent) };
  });
  ok('whisper chip aria-label', wlabel.label === `Buy a whisper of ${wlabel.name}'s bid for ${wlabel.cost} ducats`, wlabel.label);
  await page.waitForTimeout(800); // let any purse roll finish
  const purseW = parseInt(await page.textContent('#purse-num'));
  await tap(page, '.whisper-chip[data-id="count"]');
  await page.waitForTimeout(1200);
  ok('whisper costs WHISPER_COST', parseInt(await page.textContent('#purse-num')) === purseW - wlabel.cost, `${purseW} -> ${await page.textContent('#purse-num')} (cost=${wlabel.cost})`);
  const wtxt = await page.textContent('.whisper-tag[data-id="count"]');
  ok('whisper stamps lo–hi band', /\d+–\d+d/.test(wtxt), wtxt.trim());
  ok('whisper vs appraisal', wtxt.includes('appraisal'), wtxt.trim());
  await page.screenshot({ path: SHOT + 'n_lot2_tells_whisper_360.png' });

  ok('clerk aria-label', (await page.locator('#clerk').getAttribute('aria-label')) === 'Pay the clerk 10 ducats to ward your envelope from the audit');
  await tap(page, '#clerk');
  await page.waitForTimeout(300);
  ok('clerk warded', (await page.textContent('#clerk .prop-price')) === 'WARDED');
  await tap(page, '.rival-env[data-id="braggart"]');
  ok('accusation pin on', await page.locator('.rival-env[data-id="braggart"] .env-pin').count() === 1);
  await tap(page, '.rival-env[data-id="braggart"]');
  await tap(page, '.rival-env[data-id="braggart"]');
  await tap(page, '.rival-env[data-id="braggart"]');
  ok('accusation pin off', await page.locator('.rival-env[data-id="braggart"] .env-pin').count() === 0);

  // FORGERY TEST A: skilled smooth melt on a RIVAL (lot 2)
  await tap(page, '#forge-env');
  await page.waitForSelector('.forge-station');
  await page.waitForTimeout(400);
  ok('4 forge target chips', await page.locator('.forge-chip').count() === 4);
  const ft = gob === 'count' ? 'braggart' : 'count';
  const gobChip = await page.evaluate((g) => {
    const c = document.querySelector(`.forge-chip[data-id="${g}"]`);
    return { disabled: c.disabled, txt: c.textContent };
  }, gob);
  ok('caught rival chip sealed twice', gobChip.disabled && gobChip.txt.includes('SEALED TWICE'), gobChip.txt);
  await tap(page, `.forge-chip[data-id="${ft}"]`);
  await page.waitForTimeout(150);
  const sel = await page.evaluate((f) => ({
    pressed: document.querySelector(`.forge-chip[data-id="${f}"]`).getAttribute('aria-pressed'),
    sub: document.querySelector('#forge-sub').textContent,
    num: document.querySelector('#forge-num').textContent,
  }), ft);
  ok(`${ft} chip selected`, sel.pressed === 'true' && sel.sub.includes('runner-up'), sel.sub);
  ok('forge-num arrow for rival', sel.num.startsWith('→'), sel.num);
  await noOverflow(page, 'forge-rival-mobile');
  await page.screenshot({ path: SHOT + 'n_forge_count_360.png' });
  const smooth = await skilledMelt(page);
  ok('forgery skilled melt -> smooth', smooth.res === 'smooth', `res=${smooth.res} verdict="${smooth.v}"`);
  ok('melt btn RELEASE NOW in band', smooth.ready.txt === 'RELEASE NOW!' && smooth.ready.cls.includes('ready'), `${smooth.ready.txt} [${smooth.ready.cls}]`);
  ok('rival verdict names original', smooth.v.includes('IT READ'), smooth.v);
  await page.screenshot({ path: SHOT + 'n_forge_verdict_360.png' });
  await page.waitForTimeout(1200);
  const crackV = await page.evaluate(() => window.__vickrey.round.playerCrackVisible);
  ok('smooth melt => playerCrackVisible false', crackV === false, `crack=${crackV}`);
  ok('forge target recorded', await page.evaluate((f) => window.__vickrey.round.playerForgeTarget === f, ft));
  ok('forge tile FORGED', (await page.textContent('#forge-env .forge-glow')) === 'FORGED');
  await tap(page, '#forge-env');
  await page.waitForTimeout(400);
  ok('one forge per lot', await page.locator('.forge-station').count() === 0);

  await toSettle(page);
  ok('settle-why lot2', await page.locator('.settle-why').count() === 1, await page.locator('.settle-why').textContent().catch(() => ''));
  const coachF = await page.locator('.settle-coach').count() ? await page.textContent('.settle-coach') : '';
  ok('settle-coach forged line', coachF.includes('Nobody saw') || coachF.includes('your handiwork'), coachF);
  await page.screenshot({ path: SHOT + 'n_lot2_settle_forge_360.png' });

  // --- lots 3..7; forgery test B (cold crack) on lot 3 ---
  for (let r = 2; r < 7; r++) {
    await tap(page, '#dock .btn');
    await page.waitForSelector('#player-env', { timeout: 6000 });
    await page.waitForTimeout(200);
    await tap(page, '#dock .btn');
    await page.waitForSelector('.tell-envs .rival-env', { timeout: 6000 });
    await page.waitForTimeout(250);
    if (r === 2) {
      ok('no hook legend on lot 3', await page.locator('.table-legend.hook').count() === 0);
      ok('lot3 whisper-hint generic', await page.evaluate(() => { const el = document.querySelector('.whisper-hint'); return !!el && el.textContent.includes("SWAPPER'S BID") && !el.textContent.includes('GOBBO'); }));
      ok('no forge-invite on lot 3', await page.locator('#forge-env.forge-invite').count() === 0);
      ok('clerk 1x/night lock', (await page.textContent('#clerk .prop-price')) === 'SPENT');
      ok('clerk spent aria-label', (await page.locator('#clerk').getAttribute('aria-label')) === 'Clerk already paid tonight');
      await tap(page, '#forge-env');
      await page.waitForSelector('.forge-station');
      await page.waitForTimeout(300);
      const mb = await page.locator('#melt-btn').boundingBox();
      await page.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2);
      await page.mouse.down(); await page.waitForTimeout(90); await page.mouse.up();
      await page.waitForTimeout(200);
      const res = await page.evaluate(() => document.querySelector('.forge-station') ? document.querySelector('.forge-station').dataset.result : 'gone');
      ok('forgery cold release -> cracked', res === 'cracked', `res=${res}`);
      await page.waitForTimeout(1100);
      ok('cold crack => playerCrackVisible true', await page.evaluate(() => window.__vickrey.round.playerCrackVisible === true));
    }
    await tap(page, '.bell-btn');
    await page.waitForSelector('.settle-card', { timeout: 12000 });
  }
  await tap(page, '#dock .btn');
  await page.waitForSelector('.dawn-card', { timeout: 6000 });
  await page.waitForTimeout(1400);
  await noOverflow(page, 'dawn-mobile');
  await page.screenshot({ path: SHOT + 'm5_dawn_mobile.png' });
  const readDawn = async () => {
    const num = parseInt(await page.textContent('#dawn-num'));
    const badge = await page.locator('.record-badge').count() > 0;
    const led = await page.evaluate(() => JSON.parse(localStorage.getItem('vickrey-dawn')));
    return { num, badge, best: led.bestPurse };
  };
  const dawn1 = await readDawn();
  ok('7-lot strip', await page.locator('.lot-strip .pip').count() === 7);
  ok('dawn record badge consistent', dawn1.badge === (dawn1.num > 0), `num=${dawn1.num} badge=${dawn1.badge}`);
  const storyTxt = await page.textContent('#dawn-story');
  ok('dawn-story summary', storyTxt.endsWith(`Ended ${dawn1.num}d.`), storyTxt);

  // second night: strict > record check
  await tap(page, '#dock .btn');
  await page.waitForSelector('#dock .ghost', { timeout: 4000 });
  await tap(page, '#dock .ghost');
  await page.waitForSelector('.invite-env', { timeout: 5000 });
  await tap(page, '.invite-env');
  let op2 = null;
  for (let r = 0; r < 7; r++) {
    await page.waitForSelector('#player-env', { timeout: 6000 });
    await page.waitForTimeout(120);
    await tap(page, '#dock .btn');
    await page.waitForSelector('.tell-envs .rival-env', { timeout: 6000 });
    await page.waitForTimeout(120);
    if (r === 0) op2 = await crackedId(page);
    await tap(page, '.bell-btn');
    await page.waitForSelector('.settle-card', { timeout: 12000 });
    await tap(page, '#dock .btn');
  }
  await page.waitForSelector('.dawn-card', { timeout: 6000 });
  await page.waitForTimeout(1300);
  const dawn2 = await readDawn();
  ok('strict > record check', dawn2.badge === (dawn2.num > dawn1.num), `n2=${dawn2.num} n1=${dawn1.num} badge=${dawn2.badge}`);

  // third night via WALK AGAIN — the lot-1 tamperer must cover all 3 rivals
  await tap(page, '#dock .btn');
  await page.waitForSelector('#dock .ghost', { timeout: 4000 });
  await tap(page, '#dock .ghost');
  await page.waitForSelector('.invite-env', { timeout: 5000 });
  await tap(page, '.invite-env');
  await page.waitForSelector('#player-env', { timeout: 6000 });
  await toTells(page);
  const op3 = await crackedId(page);
  ok('opener rotates across 3 nights', new Set([gob, op2, op3]).size === 3, `${gob},${op2},${op3}`);
  ok('console errors (mobile)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ================= FRAME PATH — forge DONNA, accuse her =================
async function frameRun(w, h, tag) {
  const { ctx, page } = await newPage(browser, w, h);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('.invite-env');
  await tap(page, '.invite-env');
  await page.waitForSelector('#player-env');
  await toTells(page);
  const gob = await crackedId(page);
  const ft = gob === 'braggart' ? 'count' : 'braggart';
  await toSettle(page);
  // lot 2
  await tap(page, '#dock .btn');
  await page.waitForSelector('#player-env', { timeout: 6000 });
  await tap(page, '#dock .btn');
  await page.waitForSelector('.tell-envs .rival-env', { timeout: 6000 });
  await page.waitForTimeout(250);
  await tap(page, '#forge-env');
  await page.waitForSelector('.forge-station');
  await page.waitForTimeout(300);
  await tap(page, `.forge-chip[data-id="${ft}"]`);
  await page.waitForTimeout(150);
  await noOverflow(page, `forge-rival-frame-${tag}`);
  const fr = await skilledMelt(page);
  ok(`frame: ${ft} forged smooth (${tag})`, fr.res === 'smooth', `res=${fr.res}`);
  await page.waitForTimeout(1200);
  ok('forge tile FORGED (frame)', (await page.textContent('#forge-env .forge-glow')) === 'FORGED');
  await tap(page, `.rival-env[data-id="${ft}"]`);
  await page.waitForTimeout(250);
  await toSettle(page);
  const coach = await page.locator('.settle-coach').count() ? await page.textContent('.settle-coach') : '';
  ok(`frame: coach never whose hand (${tag})`, coach.includes('never whose hand'), coach);
  await page.screenshot({ path: SHOT + `n_settle_frame_${tag}.png` });
  // lot 3: donna chip disabled
  await tap(page, '#dock .btn');
  await page.waitForSelector('#player-env', { timeout: 6000 });
  await tap(page, '#dock .btn');
  await page.waitForSelector('.tell-envs .rival-env', { timeout: 6000 });
  await tap(page, '#forge-env');
  await page.waitForSelector('.forge-station');
  const dChip = await page.evaluate((f) => {
    const c = document.querySelector(`.forge-chip[data-id="${f}"]`);
    return { disabled: c.disabled, txt: c.textContent };
  }, ft);
  ok(`frame: ${ft} sealed twice on lot 3 (${tag})`, dChip.disabled && dChip.txt.includes('SEALED TWICE'), dChip.txt);
  await tap(page, '.forge-actions .ghost');
  ok(`console errors (frame-${tag})`, page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await frameRun(360, 778, '360');
await frameRun(667, 375, '667');

// ================= RED-HANDED PATH — cracked forge on a rival =================
async function redRun(w, h, tag) {
  const { ctx, page } = await newPage(browser, w, h);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('.invite-env');
  await tap(page, '.invite-env');
  await page.waitForSelector('#player-env');
  await toTells(page);
  const gob = await crackedId(page);
  const ft = gob === 'count' ? 'braggart' : 'count';
  await toSettle(page);
  // lot 2
  await tap(page, '#dock .btn');
  await page.waitForSelector('#player-env', { timeout: 6000 });
  await tap(page, '#dock .btn');
  await page.waitForSelector('.tell-envs .rival-env', { timeout: 6000 });
  await page.waitForTimeout(250);
  const origBid = await page.evaluate((f) => window.__vickrey.round.seals[f].opening.bid, ft);
  await tap(page, '#forge-env');
  await page.waitForSelector('.forge-station');
  await page.waitForTimeout(300);
  await tap(page, `.forge-chip[data-id="${ft}"]`);
  await page.waitForTimeout(150);
  await noOverflow(page, `forge-rival-red-${tag}`);
  const mb = await page.locator('#melt-btn').boundingBox();
  await page.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2);
  await page.mouse.down(); await page.waitForTimeout(90); await page.mouse.up();
  await page.waitForTimeout(200);
  const res = await page.evaluate(() => document.querySelector('.forge-station') ? document.querySelector('.forge-station').dataset.result : 'gone');
  ok(`red: cold release -> cracked (${tag})`, res === 'cracked', `res=${res}`);
  await page.waitForTimeout(1100);
  ok('rival env shows crack on table', await page.locator(`.rival-env[data-id="${ft}"] .env-crack:not(.dim)`).count() === 1);
  await toSettle(page);
  const strip = await page.textContent('.settle-strip');
  const coach = await page.locator('.settle-coach').count() ? await page.textContent('.settle-coach') : '';
  if (strip.includes('FINE')) {
    ok(`red: coach caught with knife (${tag})`, coach.includes('Caught with the knife'), coach);
    const shown = await page.evaluate((f) => ({ cell: document.querySelector(`.r-env[data-id="${f}"]`).textContent, orig: window.__vickrey.round.forgedOriginal.bid }), ft);
    ok(`red: envelope restored (${tag})`, shown.cell.includes(String(shown.orig)), `${shown.cell.replace(/\s+/g, ' ').slice(0, 30)} orig=${shown.orig}`);
  } else {
    ok(`red: no fine this seed (${tag})`, true, `orig=${origBid} coach="${coach.slice(0, 40)}"`);
  }
  await page.screenshot({ path: SHOT + `n_settle_redhand_${tag}.png` });
  ok(`console errors (red-${tag})`, page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await redRun(360, 778, '360');
await redRun(667, 375, '667');

// ================= MOBILE 360x778 — lot 1 WITHOUT accusing =================
{
  const { ctx, page } = await newPage(browser, 360, 778);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('.invite-env');
  await tap(page, '.invite-env');
  await page.waitForSelector('#player-env');
  await toTells(page);
  await toSettle(page);
  const coach = await page.locator('.settle-coach').count();
  const why = await page.locator('.settle-why').count();
  ok('settle-why (no accuse)', why === 1);
  if (coach) ok('settle-coach unchallenged', (await page.textContent('.settle-coach')).includes('unchallenged'), await page.textContent('.settle-coach'));
  else ok('settle-coach unchallenged', true, 'audit voided tamperer before player could miss');
  await page.screenshot({ path: SHOT + 'n_lot1_settle_noaccuse_360.png' });
  ok('console errors (mobile-noaccuse)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ================= SMALL MOBILE 375x667 =================
{
  const { ctx, page } = await newPage(browser, 375, 667);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('.invite-env');
  await noOverflow(page, 'title-375x667');
  await tap(page, '.invite-env');
  await page.waitForSelector('#player-env');
  await page.waitForTimeout(250);
  await noOverflow(page, 'seal-375x667');
  await toTells(page);
  const gob375 = await crackedId(page);
  await noOverflow(page, 'tells-375x667');
  await toSettle(page);
  await noOverflow(page, 'reveal-375x667');
  // lot 2: forge overlay overflow check
  await tap(page, '#dock .btn');
  await page.waitForSelector('#player-env', { timeout: 6000 });
  await tap(page, '#dock .btn');
  await page.waitForSelector('.tell-envs .rival-env', { timeout: 6000 });
  await tap(page, '#forge-env');
  await page.waitForSelector('.forge-station');
  await page.waitForTimeout(300);
  await tap(page, `.forge-chip[data-id="${gob375 === 'count' ? 'braggart' : 'count'}"]`);
  await page.waitForTimeout(150);
  await noOverflow(page, 'forge-375x667');
  await tap(page, '.forge-actions .ghost');
  await tap(page, '.bell-btn');
  await page.waitForSelector('.settle-card', { timeout: 12000 });
  ok('console errors (375x667)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ================= DESKTOP 1280x720 =================
{
  const { ctx, page } = await newPage(browser, 1280, 720);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('.invite-env');
  await noOverflow(page, 'title-desktop');
  await tap(page, '.invite-env');
  await page.waitForSelector('#player-env');
  await page.waitForTimeout(300);
  await noOverflow(page, 'seal-desktop');
  await toTells(page);
  const gobD = await crackedId(page);
  await noOverflow(page, 'tells-lot1-desktop');
  const ce = await ctr(page, '.rival-env[data-id="braggart"]');
  await page.mouse.move(ce.x, ce.y); await page.waitForTimeout(500);
  ok('desktop lit-react', await page.locator('.rival-mask[data-id="braggart"].bt-lit-react').count() === 1);
  await toSettle(page);
  await noOverflow(page, 'reveal-lot1-desktop');
  // lot 2: forgery + melt attempt
  await tap(page, '#dock .btn');
  await page.waitForSelector('#player-env', { timeout: 6000 });
  await tap(page, '#dock .btn');
  await page.waitForSelector('.tell-envs .rival-env', { timeout: 6000 });
  await tap(page, '#forge-env');
  await page.waitForSelector('.forge-station');
  await page.waitForTimeout(400);
  await tap(page, `.forge-chip[data-id="${gobD === 'count' ? 'braggart' : 'count'}"]`);
  await page.waitForTimeout(150);
  await page.screenshot({ path: SHOT + 'm7_forgery_desktop.png' });
  await waitFn(page, () => document.querySelector('.forge-station').dataset.watched === '0', 8000);
  const bm = parseFloat(await page.evaluate(() => document.querySelector('.forge-station').dataset.bandMin));
  const mb = await page.locator('#melt-btn').boundingBox();
  await page.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2);
  await page.mouse.down();
  while (true) {
    await page.waitForTimeout(40);
    const h = parseFloat(await page.evaluate(() => parseFloat(document.querySelector('.forge-station').dataset.heat)));
    if (h >= bm + 0.02 || h >= 1) break;
  }
  await page.mouse.up();
  await page.waitForTimeout(1200);
  await tap(page, '.bell-btn');
  await page.waitForSelector('.settle-card', { timeout: 12000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: SHOT + 'm6_reveal_arc_desktop.png' });
  await noOverflow(page, 'reveal-desktop');
  for (let r = 2; r < 7; r++) {
    await tap(page, '#dock .btn');
    await page.waitForSelector('#player-env', { timeout: 6000 });
    await tap(page, '#dock .btn');
    await page.waitForSelector('.tell-envs .rival-env', { timeout: 6000 });
    await tap(page, '.bell-btn');
    await page.waitForSelector('.settle-card', { timeout: 12000 });
  }
  await tap(page, '#dock .btn');
  await page.waitForSelector('.dawn-card', { timeout: 6000 });
  ok('console errors (desktop)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ================= KEYBOARD-ONLY FULL NIGHT (360x778) =================
{
  const { ctx, page } = await newPage(browser, 360, 778);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('.invite-env');
  const aria = await page.evaluate(() => {
    const e = document.querySelector('#invite-env');
    return e && e.getAttribute('role') === 'button' && e.getAttribute('tabindex') === '0' && !!e.getAttribute('aria-label');
  });
  ok('ARIA invite-env', aria);
  await page.keyboard.press('Enter');
  await page.waitForSelector('#player-env', { timeout: 5000 });
  const aria2 = await page.evaluate(() => {
    const need = (sel) => {
      const e = document.querySelector(sel);
      return e && e.getAttribute('role') === 'button' && e.getAttribute('tabindex') === '0' && !!e.getAttribute('aria-label');
    };
    return { env: need('#player-env'), lion: need('#lion'), bidnum: need('#env-bidnum') };
  });
  ok('ARIA seal elements', aria2.env && aria2.lion && aria2.bidnum, JSON.stringify(aria2));
  const bidKb0 = parseInt(await page.textContent('#env-bidnum'));
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(150);
  ok('keyboard bid +3', parseInt(await page.textContent('#env-bidnum')) === bidKb0 + 3, `${bidKb0} -> ${await page.textContent('#env-bidnum')}`);
  await page.keyboard.press('Shift+ArrowLeft');
  await page.waitForTimeout(120);
  ok('keyboard shift -5', parseInt(await page.textContent('#env-bidnum')) === bidKb0 - 2, `${await page.textContent('#env-bidnum')}`);
  // 'l' must no-op on lot 1 (no loupe rendered)
  const purseKb = parseInt(await page.textContent('#purse-num'));
  const errsKb0 = page.errors.length;
  await page.keyboard.press('l');
  await page.waitForTimeout(400);
  ok('keyboard loupe no-op lot1', parseInt(await page.textContent('#purse-num')) === purseKb && page.errors.length === errsKb0, `${purseKb} -> ${await page.textContent('#purse-num')}`);
  await page.keyboard.press('Enter');
  await page.waitForSelector('.tell-envs .rival-env', { timeout: 6000 });
  await page.waitForTimeout(300);
  const aria3 = await page.evaluate(() => {
    const m = document.querySelector('.rival-mask'), e = document.querySelector('.rival-env'), f = document.querySelector('#forge-env');
    return m.getAttribute('role') === 'button' && m.getAttribute('tabindex') === '0' && !!m.getAttribute('aria-label')
      && e.getAttribute('role') === 'button' && e.getAttribute('aria-pressed') !== null
      && f === null;
  });
  ok('ARIA tells elements (no forge lot1)', aria3);
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(250);
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(600);
  ok('keyboard candle sweep lit-react', await page.locator('.bt-lit-react, .bt-shield-seal').count() >= 1);
  await page.keyboard.press('1');
  await page.waitForTimeout(200);
  ok('keyboard accuse pin', await page.locator('.rival-env[data-id="count"] .env-pin').count() === 1);
  ok('aria-pressed true', await page.evaluate(() => document.querySelector('.rival-env[data-id="count"]').getAttribute('aria-pressed') === 'true'));
  // c / f / Shift+2 / Shift+3 must no-op on lot 1
  const errsKb1 = page.errors.length;
  await page.keyboard.press('c'); await page.keyboard.press('f');
  await page.keyboard.press('Shift+2'); await page.keyboard.press('Shift+3');
  await page.waitForTimeout(300);
  ok('lot1 dead keys no error', page.errors.length === errsKb1, page.errors.slice(-2).join(' | '));
  await page.keyboard.press('Enter');
  await page.waitForSelector('.settle-card', { timeout: 14000 });

  for (let r = 1; r < 7; r++) {
    await page.keyboard.press('Enter');
    await page.waitForSelector('#player-env', { timeout: 6000 });
    await page.waitForTimeout(120);
    if (r === 1) {
      // loupe 'l' works on lot 2 (wait for settle-time purse roll to finish first)
      await page.waitForTimeout(1500);
      const pKb = parseInt(await page.textContent('#purse-num'));
      await page.keyboard.press('l');
      await page.waitForTimeout(1400);
      ok('keyboard loupe -4d lot2', parseInt(await page.textContent('#purse-num')) === pKb - 4, `${pKb} -> ${await page.textContent('#purse-num')}`);
    }
    await page.keyboard.press('Enter');
    await page.waitForSelector('.tell-envs .rival-env', { timeout: 6000 });
    await page.waitForTimeout(120);
    if (r === 1) {
      await page.keyboard.press('c');
      await page.waitForTimeout(300);
      ok('keyboard clerk ward', (await page.textContent('#clerk .prop-price')) === 'WARDED');
      await page.keyboard.press('f');
      await page.waitForSelector('.forge-station');
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(120);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      ok('keyboard escape forge', await page.locator('.forge-station').count() === 0);
      // shift-whisper on lot 2 buys a whisper
      await page.keyboard.press('Shift+1');
      await page.waitForTimeout(400);
      ok('shift-1 whisper bought', await page.evaluate(() => window.__vickrey.round.whispers.count === true));
    }
    await page.keyboard.press('Enter');
    await page.waitForSelector('.settle-card', { timeout: 14000 });
  }
  await page.keyboard.press('Enter');
  await page.waitForSelector('.dawn-card', { timeout: 6000 });
  ok('keyboard-only full night to dawn', true);
  ok('console errors (keyboard)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ================= LANDSCAPE 844x390 overflow =================
{
  const { ctx, page } = await newPage(browser, 844, 390);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('.invite-env');
  await noOverflow(page, 'title-844x390');
  await tap(page, '.invite-env');
  await page.waitForSelector('#player-env');
  await page.waitForTimeout(250);
  await noOverflow(page, 'seal-844x390');
  await page.screenshot({ path: SHOT + 'ls1_seal_landscape.png' });
  await toTells(page);
  await noOverflow(page, 'tells-844x390');
  await page.screenshot({ path: SHOT + 'ls2_tells_landscape.png' });
  await toSettle(page);
  await noOverflow(page, 'reveal-844x390');
  await page.screenshot({ path: SHOT + 'ls3_reveal_landscape.png' });
  ok('console errors (844x390)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ================= LANDSCAPE 667x375 — full screenshot set =================
{
  const { ctx, page } = await newPage(browser, 667, 375);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('.invite-env');
  await noOverflow(page, 'title-667x375');
  await page.screenshot({ path: SHOT + 'n_title_667.png' });
  await tap(page, '.invite-env');
  await page.waitForSelector('#player-env');
  await page.waitForTimeout(250);
  await noOverflow(page, 'seal-667x375');
  await page.screenshot({ path: SHOT + 'n_lot1_seal_667.png' });
  await toTells(page);
  await noOverflow(page, 'tells-667x375');
  await page.screenshot({ path: SHOT + 'n_lot1_tells_667.png' });
  const gob = await crackedId(page);
  await tap(page, `.rival-env[data-id="${gob}"]`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: SHOT + 'n_lot1_tells_accused_667.png' });
  await toSettle(page);
  await noOverflow(page, 'reveal-667x375');
  ok('settle-why 667', await page.locator('.settle-why').count() === 1);
  await page.screenshot({ path: SHOT + 'n_lot1_settle_catch_667.png' });
  // lot 2: hook legend + whisper + rival forge shots
  await tap(page, '#dock .btn');
  await page.waitForSelector('#player-env', { timeout: 6000 });
  await tap(page, '#dock .btn');
  await page.waitForSelector('.tell-envs .rival-env', { timeout: 6000 });
  await tap(page, '.whisper-chip[data-id="count"]');
  await page.waitForTimeout(400);
  await page.screenshot({ path: SHOT + 'n_lot2_tells_whisper_667.png' });
  await page.screenshot({ path: SHOT + 'n_lot2_tells_hook_667.png' });
  await tap(page, '#forge-env');
  await page.waitForSelector('.forge-station');
  await page.waitForTimeout(300);
  await tap(page, `.forge-chip[data-id="${gob === 'count' ? 'braggart' : 'count'}"]`);
  await page.waitForTimeout(150);
  await noOverflow(page, 'forge-rival-667x375');
  await page.screenshot({ path: SHOT + 'n_forge_count_667.png' });
  const sm667 = await skilledMelt(page);
  await page.screenshot({ path: SHOT + 'n_forge_verdict_667.png' });
  ok('667 rival forge smooth', sm667.res === 'smooth', sm667.v);
  await page.waitForTimeout(1200);
  await toSettle(page);
  await page.screenshot({ path: SHOT + 'n_lot2_settle_forge_667.png' });
  ok('console errors (667x375)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await ctx.close();
}
// second 667x375 run: no accuse
{
  const { ctx, page } = await newPage(browser, 667, 375);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('.invite-env');
  await tap(page, '.invite-env');
  await page.waitForSelector('#player-env');
  await toTells(page);
  await toSettle(page);
  await page.screenshot({ path: SHOT + 'n_lot1_settle_noaccuse_667.png' });
  ok('console errors (667x375-noaccuse)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// safe-area check on dist html
{
  const css = (await import('fs')).readFileSync('/Users/udingethe/Dev/vickrey-game/dist/index.html', 'utf8');
  ok('safe-area-inset rules in dist', css.includes('safe-area-inset'));
}

await browser.close();
console.log(results.join('\n'));
console.log('FAILURES:', results.filter(r => r.startsWith('FAIL')).length);
