// VICKREY — bespoke inline SVG art.
// Style: Venetian candlelit woodcut & gold-leaf gouache — deep espresso ink
// outlines, layered parchment & crimson velvet shapes, warm gold highlights.
// Everything is hand-built paths so the single-file build carries no assets.

import { COUNT_IMG, DONNA_IMG, GOBBO_IMG, LION_IMG } from './portraits.js';

const P = {
  ink: '#241510', ink2: '#3a2418',
  parch: '#f2e3c0', parch2: '#e6d1a6', parch3: '#d8bd8a',
  gold: '#d9a93c', goldHi: '#f3cf6b', goldLo: '#9a7524',
  crim: '#9c2437', crimLo: '#6d1522', crimHi: '#c84a5e',
  emer: '#1e5a45', emerLo: '#123c2d',
  lime: '#b9a88f', lime2: '#a08c70',
  wax: '#a41f30', waxHi: '#d04050', waxLo: '#66101c',
};

// ---------- candelabra rail — 7 candles burning the night down ----------
export function svgCandles(litCount, total = 7) {
  const W = 460, H = 92, step = W / (total + 1);
  let candles = '';
  for (let i = 0; i < total; i++) {
    const x = step * (i + 1), lit = i < litCount;
    if (lit) {
      candles += `
      <g class="candle-lit" transform="translate(${x},0)">
        <rect x="-7" y="42" width="14" height="40" rx="3" fill="${P.parch}" stroke="${P.ink}" stroke-width="1.6"/>
        <path d="M-7,52 Q-2,58 -7,64 M7,48 Q3,56 7,62" fill="none" stroke="${P.parch3}" stroke-width="1.4"/>
        <path d="M-4,44 q2,6 -1,10 M5,50 q-2,5 0,9" fill="none" stroke="${P.parch3}" stroke-width="1" opacity=".7"/>
        <rect x="-1.1" y="36" width="2.2" height="7" fill="${P.ink2}"/>
        <g class="candle-flame" style="transform-origin:${x}px 34px">
          <path d="M0,18 C5,26 4.6,33 0,37 C-4.6,33 -5,26 0,18 Z" fill="${P.goldHi}" opacity=".95"/>
          <path d="M0,24 C3,29 2.6,33.4 0,35.6 C-2.6,33.4 -3,29 0,24 Z" fill="#ff9d3c"/>
          <ellipse cx="0" cy="33" rx="1.8" ry="2.6" fill="#fff6d8"/>
        </g>
        <ellipse cx="0" cy="30" rx="14" ry="11" fill="url(#glowG)" opacity=".5" class="candle-halo"/>
      </g>`;
    } else {
      candles += `
      <g class="candle-out" transform="translate(${x},0)">
        <path d="M-7,78 L-7,64 Q-5,58 -3,62 L-1,58 L1,62 L4,57 L7,63 L7,78 Z" fill="${P.parch2}" stroke="${P.ink}" stroke-width="1.6"/>
        <rect x="-1" y="58" width="2" height="4" fill="${P.ink2}"/>
        <path class="candle-smoke" d="M0,56 C-3,48 4,44 0,36 C-4,28 3,24 1,16" fill="none" stroke="${P.lime2}" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>
      </g>`;
    }
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" aria-hidden="true">
  <defs>
    <radialGradient id="glowG" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${P.goldHi}" stop-opacity=".9"/>
      <stop offset="100%" stop-color="${P.goldHi}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  ${candles}
  <path d="M6,80 Q${W/2},70 ${W-6},80 L${W-6},86 L6,86 Z" fill="${P.goldLo}" stroke="${P.ink}" stroke-width="1.8"/>
  <rect x="${W/2-3}" y="86" width="6" height="4" fill="${P.goldLo}" stroke="${P.ink}" stroke-width="1.4"/>
  <path d="M8,82 Q${W/2},74 ${W-8},82" fill="none" stroke="${P.goldHi}" stroke-width="1.2" opacity=".7"/>
  </svg>`;
}

// ---------- Bocca di Leone — sculpted lion in a carved brass rosette ----------
export function svgLionMouth() {
  return `<div class="lion-comp" aria-hidden="true">
  <div class="lion-photo" style="background-image:url(${LION_IMG})"></div>
  <svg class="lion-ring" viewBox="0 0 200 200">
    <circle cx="100" cy="100" r="96" fill="none" stroke="${P.goldLo}" stroke-width="7"/>
    <circle cx="100" cy="100" r="90" fill="none" stroke="${P.gold}" stroke-width="2.4"/>
    <circle cx="100" cy="100" r="85" fill="none" stroke="${P.goldLo}" stroke-width="1.4" stroke-dasharray="5 6"/>
    ${[0,1,2,3,4,5,6,7].map(i => `<rect x="96" y="2" width="8" height="11" rx="2" fill="${P.goldLo}" stroke="${P.ink}" stroke-width="1" transform="rotate(${i*45} 100 100)"/>`).join('')}
  </svg>
  <div class="lion-jaw-glow"></div>
  <div class="lion-pupil lp"></div>
  <div class="lion-pupil rp"></div>
  </div>`;
}

// ---------- the three masked rivals ----------
export function svgMask(id, opts = {}) {
  const grudge = opts.grudge || 0;
  const anim = opts.anim ? ` anim-${opts.anim}` : '';
  const imgs = { count: COUNT_IMG, braggart: DONNA_IMG, gobbo: GOBBO_IMG };
  const props = {
    count: `<svg class="cameo-prop mask-cuff" viewBox="0 0 60 60">
      <path d="M8,60 L10,44 Q12,34 22,32 L36,34 L40,60 Z" fill="${P.crimLo}" stroke="${P.ink}" stroke-width="2"/>
      <path d="M12,42 Q12,30 20,28 Q32,26 34,34 L34,44 Z" fill="${P.parch}" stroke="${P.ink}" stroke-width="2"/>
      <path d="M13,38 q5,-4 10,-1 q5,3 10,-2" fill="none" stroke="${P.parch3}" stroke-width="1.6"/>
      <path d="M19,30 l2,-9 l3,9 M25,29 l3,-9 l3,9 M31,30 l3,-8 l3,8" stroke="${P.parch}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <circle cx="30" cy="46" r="2.4" fill="${P.wax}"/>
    </svg>`,
    braggart: `<svg class="cameo-prop mask-fan" viewBox="0 0 64 64" style="transform-origin:16px 56px">
      ${[0,1,2,3,4,5].map(i => {
        const a = -78 + i * 13.5;
        const x2 = 16 + Math.cos(a * Math.PI / 180) * 48, y2 = 56 + Math.sin(a * Math.PI / 180) * 48;
        return `<path d="M16,56 L${x2.toFixed(1)},${y2.toFixed(1)}" stroke="${i % 2 ? '#1c1210' : P.gold}" stroke-width="7" stroke-linecap="round"/>`;
      }).join('')}
      ${[0,1,2,3,4,5].map(i => {
        const a = -78 + i * 13.5;
        const x2 = 16 + Math.cos(a * Math.PI / 180) * 46, y2 = 56 + Math.sin(a * Math.PI / 180) * 46;
        return `<path d="M16,56 L${x2.toFixed(1)},${y2.toFixed(1)}" stroke="${P.goldHi}" stroke-width="1.2" opacity=".8"/>`;
      }).join('')}
      <circle cx="16" cy="56" r="4" fill="${P.goldLo}" stroke="${P.ink}" stroke-width="1.4"/>
    </svg>`,
    gobbo: `<svg class="cameo-prop mask-hand" viewBox="0 0 60 60">
      <path d="M10,60 L14,40 Q16,30 26,28 L40,30 L44,60 Z" fill="${P.emerLo}" stroke="${P.ink}" stroke-width="2"/>
      <path d="M18,40 l-2,-12 q1,-4 4,-2 l1,12 M24,38 l0,-14 q1,-4 4,-1 l0,14 M30,38 l1,-12 q2,-4 4,-1 l-1,12 M36,38 l3,-10 q2,-3 4,-1 l-3,11" fill="none" stroke="#241a12" stroke-width="4.6" stroke-linecap="round"/>
      <path d="M18,40 l-2,-12 M24,38 l0,-14 M30,38 l1,-12 M36,38 l3,-10" fill="none" stroke="${P.goldLo}" stroke-width="1" stroke-linecap="round" opacity=".7"/>
    </svg>`,
  };
  const names = { count: 'Count Veridio', braggart: 'Donna Superba', gobbo: 'Il Gobbo' };
  return `<div class="cameo${anim}${grudge > 0 ? ' grudged' : ''}" role="img" aria-label="${names[id]}">
    <div class="cameo-img" style="background-image:url(${imgs[id]})"></div>
    <svg class="cameo-bezel" viewBox="0 0 100 120" aria-hidden="true">
      <ellipse cx="50" cy="58" rx="46" ry="54" fill="none" stroke="${P.goldLo}" stroke-width="4.5"/>
      <ellipse cx="50" cy="58" rx="42" ry="50" fill="none" stroke="${P.gold}" stroke-width="1.8"/>
      <ellipse cx="50" cy="58" rx="38" ry="46" fill="none" stroke="${P.goldLo}" stroke-width="1" stroke-dasharray="4 5" opacity=".8"/>
      <circle cx="50" cy="3.5" r="3" fill="${P.gold}" stroke="${P.ink}" stroke-width="1"/>
      <ellipse cx="50" cy="58" rx="42" ry="50" fill="url(#cvig)"/>
      <defs><radialGradient id="cvig" cx="50%" cy="38%" r="75%">
        <stop offset="55%" stop-color="rgba(0,0,0,0)"/><stop offset="100%" stop-color="rgba(8,4,2,.72)"/>
      </radialGradient></defs>
    </svg>
    <div class="grudge-aura"></div>
    ${props[id]}
  </div>`;
}

// ---------- the ten lot relics ----------
export function svgLotRelic(iconKey, unsounded = false) {
  const emblems = {
    glass: `<path d="M40,30 L56,30 L52,44 L52,60 L56,66 L40,66 L44,60 L44,44 Z" fill="${P.gold}" stroke="${P.ink}" stroke-width="2"/><path d="M43,34 L53,34" stroke="${P.goldHi}" stroke-width="1.6"/><path d="M45,44 q3,6 0,12" fill="none" stroke="${P.parch}" stroke-width="1.6" opacity=".8"/><ellipse cx="48" cy="52" rx="4" ry="5" fill="${P.crim}" opacity=".5"/>`,
    cipher: `<circle cx="48" cy="42" r="12" fill="none" stroke="${P.gold}" stroke-width="3"/><circle cx="48" cy="42" r="5" fill="${P.gold}" stroke="${P.ink}" stroke-width="1.6"/><path d="M48,54 L48,66 L54,66 L54,62 L58,62 L58,66 L62,66 L62,58" fill="none" stroke="${P.gold}" stroke-width="3.4" stroke-linecap="round"/>`,
    informer: `<path d="M36,40 Q48,32 60,40 Q56,48 48,50 Q40,48 36,40 Z" fill="${P.parch}" stroke="${P.ink}" stroke-width="2"/><ellipse cx="48" cy="41" rx="4" ry="2.6" fill="${P.ink}"/><path d="M60,44 q6,4 4,10 M64,40 q8,6 6,14" fill="none" stroke="${P.gold}" stroke-width="1.6" stroke-linecap="round"/><path d="M40,58 q8,6 16,0" fill="none" stroke="${P.crim}" stroke-width="2" stroke-linecap="round"/>`,
    cardinal: `<path d="M38,40 Q48,26 58,40 L58,50 L38,50 Z" fill="${P.crim}" stroke="${P.ink}" stroke-width="2"/><rect x="44" y="52" width="8" height="14" fill="${P.gold}" stroke="${P.ink}" stroke-width="1.6"/><path d="M48,55 L48,63 M45,58 L51,58" stroke="${P.ink}" stroke-width="1.6"/><path d="M40,42 Q48,32 56,42" fill="none" stroke="${P.crimHi}" stroke-width="1.4"/>`,
    salt: `<path d="M38,60 L44,42 L52,42 L58,60 Z" fill="${P.parch}" stroke="${P.ink}" stroke-width="2"/><path d="M42,50 L54,50 M44,46 L52,46" stroke="${P.gold}" stroke-width="1.4"/><path d="M46,42 L46,36 M50,42 L50,34" stroke="${P.ink2}" stroke-width="2" stroke-linecap="round"/><path d="M42,63 q3,-4 6,0 q3,4 6,0" fill="none" stroke="${P.parch3}" stroke-width="1.6"/>`,
    lagoon: `<path d="M34,52 Q48,44 62,52 L58,60 L38,60 Z" fill="${P.goldLo}" stroke="${P.ink}" stroke-width="2"/><path d="M48,44 L48,30 M48,30 L58,40 L48,40 Z" fill="${P.parch}" stroke="${P.ink}" stroke-width="1.6"/><path d="M32,64 q4,-4 8,0 q4,4 8,0 q4,-4 8,0 q4,4 8,0" fill="none" stroke="${P.emer}" stroke-width="2" stroke-linecap="round"/>`,
    mass: `<path d="M36,34 L60,34 M36,40 L60,40 M36,46 L60,46" stroke="${P.ink2}" stroke-width="1.4"/><ellipse cx="46" cy="44" rx="4" ry="3" fill="${P.gold}" stroke="${P.ink}" stroke-width="1.4" transform="rotate(-18 46 44)"/><path d="M50,42 L50,30 q5,2 6,6" fill="none" stroke="${P.ink}" stroke-width="1.8"/><ellipse cx="56" cy="56" rx="4" ry="3" fill="${P.gold}" stroke="${P.ink}" stroke-width="1.4" transform="rotate(-18 56 56)"/><path d="M60,54 L60,42" stroke="${P.ink}" stroke-width="1.8"/>`,
    widow: `<path d="M38,36 Q48,26 58,36 L58,50 Q48,44 38,50 Z" fill="${P.ink2}" stroke="${P.ink}" stroke-width="2"/><ellipse cx="48" cy="44" rx="7" ry="8" fill="${P.parch}" stroke="${P.ink}" stroke-width="1.6"/><path d="M44,42 q2,-2 4,0 M52,42 q-2,-2 -4,0" stroke="${P.ink}" stroke-width="1.2" fill="none"/><path d="M46,54 q-3,4 0,7 q4,-2 0,-7" fill="${P.emer}" stroke="${P.ink}" stroke-width="1"/>`,
    spice: `<path d="M36,46 Q36,34 48,34 Q60,34 60,46 L60,52 Q48,58 36,52 Z" fill="${P.goldLo}" stroke="${P.ink}" stroke-width="2"/><ellipse cx="48" cy="46" rx="10" ry="4" fill="${P.ink2}"/><circle cx="44" cy="44" r="2" fill="${P.crim}"/><circle cx="50" cy="45" r="2" fill="${P.gold}"/><circle cx="55" cy="44" r="2" fill="${P.emer}"/><path d="M60,38 L68,30" stroke="${P.ink2}" stroke-width="3" stroke-linecap="round"/><path d="M38,60 q5,4 10,0 q5,-4 10,0" fill="none" stroke="${P.gold}" stroke-width="1.6"/>`,
    plague: `<path d="M40,34 Q54,28 64,36 L74,46 L64,50 Q58,60 46,58 Q36,54 36,44 Q36,37 40,34 Z" fill="${P.parch2}" stroke="${P.ink}" stroke-width="2"/><circle cx="52" cy="42" r="4" fill="${P.ink}"/><circle cx="52" cy="42" r="6.5" fill="none" stroke="${P.goldLo}" stroke-width="1.6"/><path d="M64,46 q-8,2 -10,8" fill="none" stroke="${P.ink2}" stroke-width="1.6"/><path d="M42,58 q4,4 10,3" fill="none" stroke="${P.ink}" stroke-width="1.4"/>`,
  };
  const e = emblems[iconKey] || emblems.cipher;
  const waves = unsounded
    ? `<circle cx="48" cy="48" r="34" fill="none" stroke="${P.gold}" stroke-width="1" stroke-dasharray="2 8" opacity=".5"/>
       <g class="unsounded-needle" style="transform-origin:48px 48px">
         <path d="M48,16 L51,44 L45,44 Z" fill="${P.goldLo}" stroke="${P.ink}" stroke-width="1"/>
         <path d="M48,80 L45,52 L51,52 Z" fill="${P.crim}" stroke="${P.ink}" stroke-width="1"/>
         <circle cx="48" cy="48" r="3" fill="${P.gold}" stroke="${P.ink}" stroke-width="1.2"/>
       </g>`
    : '';
  return `<svg viewBox="0 0 96 96" width="100%" aria-hidden="true">
  <path d="M48,6 L74,18 L88,44 L80,72 L48,90 L16,72 L8,44 L22,18 Z" fill="${P.parch2}" stroke="${P.goldLo}" stroke-width="3"/>
  <path d="M48,10 L70,21 L83,44 L76,69 L48,85 L20,69 L13,44 L26,21 Z" fill="none" stroke="${P.gold}" stroke-width="1.6"/>
  ${waves}${e}</svg>`;
}

// ---------- the physical envelope ----------
export function svgEnvelope(opts = {}) {
  const { cracked = false, accused = false, warded = false, bid = null,
          opened = false, voided = false, verified = false, audited = false,
          winner = false, isSecondPrice = false, hash = null, dimCrack = false } = opts;
  const crack = cracked
    ? `<path class="env-crack${dimCrack ? ' dim' : ''}" d="M60,52 L68,60 L63,66 L73,70 L68,76 L80,82" fill="none" stroke="#ff7080" stroke-width="2.4" stroke-linecap="round"/>
       <circle class="wax-bead" cx="79" cy="82" r="2.6" fill="${P.waxHi}"><animate attributeName="opacity" values="1;.45;1" dur="1.6s" repeatCount="indefinite"/></circle>
       <path d="M62,58 L69,63 L66,68 L74,71 L71,77" fill="none" stroke="${P.waxLo}" stroke-width="3.4" opacity=".55"/>`
    : '';
  const pin = accused
    ? `<g class="env-pin" style="transform-origin:70px 66px">
        <path d="M84,50 L96,40" stroke="${P.ink}" stroke-width="3.6" stroke-linecap="round"/>
        <path d="M70,62 L84,50" stroke="${P.goldLo}" stroke-width="2.4" stroke-linecap="round"/>
        <circle cx="84" cy="50" r="3.4" fill="${P.crim}" stroke="${P.ink}" stroke-width="1.2"/>
        <path d="M88,48 q4,-6 8,-5 q-2,4 -6,6" fill="${P.crimHi}"/>
        <circle cx="70" cy="62" r="4.5" fill="${P.crim}" stroke="${P.ink}" stroke-width="1.4"/>
      </g>`
    : '';
  const ward = warded
    ? `<g class="ward-ribbon">
        <path d="M104,50 L128,74 L120,82 L96,58 Z" fill="${P.gold}" stroke="${P.ink}" stroke-width="1.4" opacity=".95"/>
        <path d="M108,50 L114,46 L120,52" fill="none" stroke="${P.goldHi}" stroke-width="1.6"/>
        <text x="112" y="72" font-size="6.5" fill="${P.ink}" transform="rotate(45 112 72)" font-family="Georgia,serif" letter-spacing=".5">WARD</text>
      </g>`
    : '';
  const slip = opened && bid != null
    ? `<g class="env-slip">
        <path d="M28,4 L112,4 L110,40 L30,40 Z" fill="${P.parch}" stroke="${P.ink}" stroke-width="1.8"/>
        <path d="M32,11 L108,11" stroke="${P.parch3}" stroke-width="1"/>
        <text x="70" y="32" text-anchor="middle" font-size="21" font-family="Georgia,serif" font-weight="bold" fill="${P.ink}">${bid}</text>
      </g>`
    : (bid != null ? `<g class="env-bidpill"><rect x="50" y="28" width="40" height="16" rx="8" fill="${P.parch}" stroke="${P.goldLo}" stroke-width="1.4"/><text x="70" y="40" text-anchor="middle" font-size="12.5" font-family="Georgia,serif" font-weight="bold" fill="${P.ink}">${bid}d</text></g>` : '');
  const stampCol = voided ? '#ff7080' : verified ? '#7ef0a8' : '#f3cf6b';
  const stampTxt = voided ? 'VOID' : verified ? 'SEAL HOLDS' : 'AUDITED';
  const stampW = voided ? 38 : 66;
  const stamp = (voided || verified || audited)
    ? `<g class="env-stamp" transform="rotate(-2 70 85)"><rect x="${70 - stampW / 2}" y="78" width="${stampW}" height="14" rx="7" fill="#140b07" fill-opacity=".94" stroke="${stampCol}" stroke-width="1.6"/><text x="70" y="88" text-anchor="middle" font-size="8.6" fill="${stampCol}" font-family="Georgia,serif" font-weight="bold" letter-spacing="1">${stampTxt}</text></g>`
    : '';
  const crown = winner
    ? `<g class="env-crown" style="transform-origin:70px 16px"><path d="M56,16 L60,4 L66,14 L70,2 L74,14 L80,4 L84,16 Z" fill="${P.gold}" stroke="${P.ink}" stroke-width="1.6"/></g>`
    : '';
  const secondTag = isSecondPrice
    ? `<text x="70" y="96" text-anchor="middle" font-size="8" fill="${P.gold}" font-family="Georgia,serif" letter-spacing="1">2ND PRICE</text>`
    : '';
  const hashTag = hash
    ? `<text x="128" y="90" text-anchor="end" font-size="7" fill="${P.goldLo}" font-family="monospace">${hash}</text>`
    : '';
  return `<svg viewBox="0 0 140 100" width="100%" aria-hidden="true">
  <rect x="14" y="24" width="112" height="66" rx="4" fill="${P.parch2}" stroke="${P.ink}" stroke-width="2.4"/>
  <path d="M14,28 L70,62 L126,28" fill="none" stroke="${P.parch3}" stroke-width="1.6"/>
  <path class="env-flap" d="M14,24 L70,60 L126,24" fill="${P.parch}" stroke="${P.ink}" stroke-width="1.8" style="transform-origin:70px 24px" transform="${opened ? 'scale(1,-0.6) translate(0,-14)' : ''}" opacity="${opened ? .9 : 1}"/>
  <path d="M18,86 L122,86" stroke="${P.parch3}" stroke-width="1.2"/>
  ${slip}
  <g class="env-wax">
    <circle cx="70" cy="66" r="17" fill="${P.wax}" stroke="${P.waxLo}" stroke-width="2.4"/>
    <circle cx="70" cy="66" r="13" fill="none" stroke="${P.waxHi}" stroke-width="1" opacity=".8"/>
    <path d="M62,72 Q64,60 70,58 Q76,60 78,72 Q73,68 70,68 Q67,68 62,72 Z" fill="${P.goldLo}" stroke="${P.waxLo}" stroke-width="1.2"/>
    <circle cx="66" cy="64" r="1.3" fill="${P.waxLo}"/><circle cx="74" cy="64" r="1.3" fill="${P.waxLo}"/>
    <path d="M60,74 q10,-4 20,0" fill="none" stroke="${P.waxHi}" stroke-width="1.2" opacity=".8"/>
  </g>
  ${crack}${pin}${ward}${stamp}${crown}${secondTag}${hashTag}
  </svg>`;
}

// ---------- tabletop props ----------
export function svgLoupe() {
  return `<svg viewBox="0 0 64 64" width="100%" aria-hidden="true">
  <circle cx="27" cy="27" r="17" fill="#c8d8dc" fill-opacity=".35" stroke="${P.goldLo}" stroke-width="4"/>
  <circle cx="27" cy="27" r="12.5" fill="none" stroke="${P.gold}" stroke-width="1.4" opacity=".8"/>
  <path d="M20,22 q4,-6 10,-5" fill="none" stroke="#fff" stroke-width="2" opacity=".7" stroke-linecap="round"/>
  <rect x="38" y="38" width="18" height="8" rx="4" transform="rotate(45 38 38)" fill="${P.ink2}" stroke="${P.goldLo}" stroke-width="1.6"/>
  </svg>`;
}

export function svgClerkHand() {
  return `<svg viewBox="0 0 64 64" width="100%" aria-hidden="true">
  <path d="M14,56 L18,34 Q20,24 30,22 L44,24 L48,56 Z" fill="${P.ink2}" stroke="${P.goldLo}" stroke-width="1.8"/>
  <path d="M20,34 L26,20 q2,-4 5,-1 l-2,14 M28,32 L32,16 q2,-4 5,-1 l-1,16 M36,32 L40,16 q2,-4 5,-1 l-2,16 M44,32 L48,20 q2,-3 4,-1 l-3,14" fill="none" stroke="${P.parch}" stroke-width="4" stroke-linecap="round"/>
  <path d="M16,40 q4,4 10,3" fill="none" stroke="${P.gold}" stroke-width="1.6"/>
  <rect x="13" y="52" width="36" height="7" rx="3" fill="${P.goldLo}" stroke="${P.ink}" stroke-width="1.4"/>
  </svg>`;
}

export function svgBell() {
  return `<svg viewBox="0 0 64 64" width="100%" aria-hidden="true">
  <path d="M20,42 Q20,26 32,26 Q44,26 44,42 Z" fill="${P.gold}" stroke="${P.ink}" stroke-width="2"/>
  <path d="M24,36 Q32,30 40,36" fill="none" stroke="${P.goldHi}" stroke-width="1.6" opacity=".9"/>
  <circle cx="32" cy="24" r="4" fill="${P.goldLo}" stroke="${P.ink}" stroke-width="1.6"/>
  <rect x="14" y="42" width="36" height="6" rx="3" fill="${P.ink2}" stroke="${P.goldLo}" stroke-width="1.4"/>
  <circle cx="32" cy="50" r="3" fill="${P.goldLo}" stroke="${P.ink}" stroke-width="1.4"/>
  </svg>`;
}

// coin stack: 1–4 columns grow with the purse
export function svgCoinStack(purse = 0) {
  const cols = Math.max(1, Math.min(4, Math.floor(Math.max(0, purse) / 40) + (purse > 0 ? 1 : 0)));
  const heights = [0, 0, 0, 0];
  let rem = Math.max(0, purse);
  for (let i = 0; i < cols; i++) {
    heights[i] = Math.max(2, Math.min(6, Math.round(rem / (cols - i) / 18)));
    rem -= heights[i] * 18;
  }
  const coin = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="4.6" fill="${P.gold}" stroke="${P.ink}" stroke-width="1.4"/>
    <ellipse cx="${x}" cy="${y - 1}" rx="8" ry="3" fill="none" stroke="${P.goldHi}" stroke-width="1"/>`;
  let stacks = '';
  for (let i = 0; i < cols; i++) {
    const x = 14 + i * 15;
    for (let j = 0; j < heights[i]; j++) stacks += coin(x, 50 - j * 5);
  }
  const label = `<text x="36" y="62" text-anchor="middle" font-size="8" fill="${P.goldLo}" font-family="Georgia,serif" letter-spacing="1">DUCATS</text>`;
  return `<svg viewBox="0 0 72 64" width="100%" aria-hidden="true">${stacks}${label}</svg>`;
}

export function svgWhisperEar() {
  return `<svg viewBox="0 0 64 64" width="100%" aria-hidden="true">
  <path d="M20,40 Q16,22 32,18 Q48,20 46,34 Q44,44 34,46 Q30,48 32,54 L26,56 Q24,48 30,42" fill="${P.parch2}" stroke="${P.ink}" stroke-width="2.2"/>
  <path d="M28,32 Q28,24 36,24 Q42,26 40,34" fill="none" stroke="${P.ink2}" stroke-width="2"/>
  <path d="M48,22 q6,-4 10,-1 M50,30 q7,-2 11,2" fill="none" stroke="${P.gold}" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`;
}

// ---------- venetian brass balance scale: appraisal stone vs your coins ----------
export function svgBalanceScale(bid, est, unsounded) {
  const angle = Math.max(-20, Math.min(20, ((bid - est) / Math.max(1, est)) * 32));
  const cls = Math.abs(bid - est) <= est * 0.08 ? 'bal-fair' : bid < est ? 'bal-low' : 'bal-high';
  const drop = (x, top, bottom) => {
    // pan hangs from beam end; rotate attachment point about pivot (110,18)
    const rad = (angle * Math.PI) / 180;
    const ax = 110 + (x - 110) * Math.cos(rad) - (top - 18) * Math.sin(rad);
    const ay = 18 + (x - 110) * Math.sin(rad) + (top - 18) * Math.cos(rad);
    return { ax, ay };
  };
  const L = drop(48, 24, 0), R = drop(172, 24, 0);
  return `<svg viewBox="0 0 220 76" class="balance-scale ${cls}" data-angle="${angle.toFixed(1)}" aria-hidden="true">
    <path d="M104,10 L116,10 L112,18 L108,18 Z" fill="${P.goldLo}" stroke="${P.ink}" stroke-width="1.4"/>
    <path d="M108,18 L112,18 L114,66 L106,66 Z" fill="${P.goldLo}" stroke="${P.ink}" stroke-width="1.6"/>
    <path d="M96,66 L124,66 L128,73 L92,73 Z" fill="${P.ink2}" stroke="${P.goldLo}" stroke-width="1.4"/>
    <circle cx="110" cy="10" r="4.6" fill="${P.gold}" stroke="${P.ink}" stroke-width="1.4"/>
    <circle cx="110" cy="10" r="1.8" fill="${P.goldHi}"/>
    <g class="scale-beam" style="transform-origin:110px 18px;transform:rotate(${angle.toFixed(1)}deg)">
      <path d="M46,16 L174,16 L174,20 L46,20 Z" fill="${P.gold}" stroke="${P.ink}" stroke-width="1.6"/>
      <circle cx="48" cy="18" r="2.6" fill="${P.goldHi}" stroke="${P.ink}" stroke-width="1"/>
      <circle cx="172" cy="18" r="2.6" fill="${P.goldHi}" stroke="${P.ink}" stroke-width="1"/>
    </g>
    <g class="scale-pan left-pan">
      <path d="M${L.ax},${L.ay} L${L.ax - 13},${L.ay + 22} M${L.ax},${L.ay} L${L.ax + 13},${L.ay + 22}" stroke="${P.goldLo}" stroke-width="1.6"/>
      <path d="M${L.ax - 16},${L.ay + 22} Q${L.ax},${L.ay + 34} ${L.ax + 16},${L.ay + 22} Z" fill="${P.goldLo}" stroke="${P.ink}" stroke-width="1.5"/>
      <ellipse cx="${L.ax}" cy="${L.ay + 18}" rx="9" ry="7" fill="${P.lime}" stroke="${P.ink}" stroke-width="1.4" class="${unsounded ? 'unsounded-sway' : ''}"/>
      <text x="${L.ax}" y="${L.ay + 20.5}" text-anchor="middle" font-size="6.4" font-family="Georgia,serif" font-weight="bold" fill="${P.ink}">≈${est}</text>
    </g>
    <g class="scale-pan right-pan">
      <path d="M${R.ax},${R.ay} L${R.ax - 13},${R.ay + 22} M${R.ax},${R.ay} L${R.ax + 13},${R.ay + 22}" stroke="${P.goldLo}" stroke-width="1.6"/>
      <path d="M${R.ax - 16},${R.ay + 22} Q${R.ax},${R.ay + 34} ${R.ax + 16},${R.ay + 22} Z" fill="${P.goldLo}" stroke="${P.ink}" stroke-width="1.5"/>
      <ellipse cx="${R.ax - 4}" cy="${R.ay + 18}" rx="7" ry="3.4" fill="${P.gold}" stroke="${P.ink}" stroke-width="1.2"/>
      <ellipse cx="${R.ax + 4}" cy="${R.ay + 15}" rx="7" ry="3.4" fill="${P.gold}" stroke="${P.ink}" stroke-width="1.2"/>
      <ellipse cx="${R.ax}" cy="${R.ay + 12}" rx="7" ry="3.4" fill="${P.goldHi}" stroke="${P.ink}" stroke-width="1.2"/>
      <text x="${R.ax}" y="${R.ay + 14}" text-anchor="middle" font-size="6.4" font-family="Georgia,serif" font-weight="bold" fill="${P.ink}">${bid}</text>
    </g>
  </svg>`;
}

// ---------- heated brass palette knife for the wax-forgery station ----------
export function svgHeatedKnife() {
  return `<svg viewBox="0 0 96 28" class="heated-knife" aria-hidden="true">
    <defs>
      <linearGradient id="kn-heat" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#8a6a2c"/><stop offset=".55" stop-color="#d9a93c"/>
        <stop offset=".85" stop-color="#ffb84d"/><stop offset="1" stop-color="#ff7040"/>
      </linearGradient>
    </defs>
    <path d="M4,14 L58,10 L58,18 Z" fill="url(#kn-heat)" stroke="${P.ink}" stroke-width="1.4"/>
    <path d="M10,14 L50,12.4" stroke="#ffe9a8" stroke-width="1" opacity=".8"/>
    <circle class="knife-tip" cx="8" cy="14" r="3.4" fill="#ffb84d" style="filter:drop-shadow(0 0 5px #ff9040)"/>
    <path d="M58,10 L92,8 Q96,9 95.4,13 L94.6,19 Q94,22 90,21.4 L58,18 Z" fill="${P.ink2}" stroke="${P.ink}" stroke-width="1.5"/>
    <path d="M64,11.4 L90,10 M64,15 L92,15 M64,18.6 L90,19.6" stroke="${P.goldLo}" stroke-width="1"/>
  </svg>`;
}
