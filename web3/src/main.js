import './styles.css';
import { BrowserProvider, Contract, hexlify, ZeroAddress } from 'ethers';
import deployment from '../../deployments/sepolia.json';
import tableUrl from '../../art/perfect-seal-table.jpg';
import countUrl from '../../art/count.webp';
import donnaUrl from '../../art/donna.webp';
import gobboUrl from '../../art/gobbo.webp';
import envelopeUrl from '../../art/envelope.webp';
import astrolabeArtUrl from '../../art/lots/astrolabe.webp';
import fanArtUrl from '../../art/lots/fan.webp';
import reliquaryArtUrl from '../../art/lots/reliquary.webp';
import clockArtUrl from '../../art/lots/clock.webp';
import { playPaperSealRitual, startCipherRitual, startWaxRitual, playOpeningRitual, playOpeningRitualInteractive, playPerfectOpeningInteractive } from './ritual.js';
import { loadCareer, saveCareer, recordPracticeEvening, recordSealResult, reputationTier, clerkWelcome } from './career.js';
import { speakClerk, prefetchClerkLine } from './clerk-voice.js';
import { tonightKey, tonightOrdering, rngForRound, featuredChainLotId, stairwellGossip } from './tonight.js';
import { eveningTestimony, sealTestimony } from './testimony.js';
import { lotKeyFor, hydrateLot3d } from './lot3d.js';
import { unlockAudio, startAmbient, playVoiceSequence, clipsForReactions, toggleMuted, isMuted, audioDebug, playSfx } from './audio.js';
import { RIVALS, makeMemory, dealRound, resolveRound, readingLines, FINES } from './practice-game.js';

const CONTRACT_ADDRESS = deployment.contract.address;
const EXPLORER = deployment.network.explorer;
const SEPOLIA_CHAIN_ID = '0xaa36a7';
const ZERO_HASH = `0x${'0'.repeat(64)}`;
const PRACTICE_ACCOUNT = '0x00000000000000000000000000000000000000c4';
const PRACTICE_COMPLETIONS_KEY = 'vickrey.practiceCompletions';
const PRACTICE_EVENING_LENGTH = 3;

const ABI = [
  'function submitBid(uint256 lotId, bytes32 encryptedBid, bytes inputProof)',
  'function closeAndReveal(uint256 lotId)',
  'function getLot(uint256 lotId) view returns (tuple(address creator, bytes32 lotCommitment, uint64 closeTime, uint8 bidCount, bool settled))',
  'function seatsOf(uint256 lotId) view returns (address[4])',
  'function bidCipher(uint256 lotId, uint8 seat) view returns (bytes32)',
  'function winnerIndexCipher(uint256 lotId) view returns (bytes32)',
  'function secondPriceCipher(uint256 lotId) view returns (bytes32)',
];

const CHARACTERS = [
  {
    name: 'Count Veridio',
    epithet: 'the white arithmetic',
    read: 'bids close to value',
    image: countUrl,
    tell: 'Bids what things are worth. Then hates himself for it.',
    action: 'checks value',
    voice: 'Worth has a number.',
  },
  {
    name: 'Donna Superba',
    epithet: 'the golden appetite',
    read: 'overbids for glory',
    image: donnaUrl,
    tell: 'Overbids beautifully. Cryptography cannot cure vanity.',
    action: 'reaches high',
    voice: 'Glory has no ceiling.',
  },
  {
    name: 'Il Gobbo',
    epithet: 'the patient knife',
    read: 'bids low and exact',
    image: gobboUrl,
    tell: 'Bids low, exact, and faintly insulting.',
    action: 'eyes paper',
    voice: 'Paper talks.',
  },
  {
    name: 'You',
    epithet: 'the open chair',
    read: 'one number · no witnesses',
    image: envelopeUrl,
    tell: 'One envelope. One number. No witnesses.',
  },
];

function readPracticeCompletions() {
  try {
    return Number(localStorage.getItem(PRACTICE_COMPLETIONS_KEY) || 0);
  } catch (_) {
    return 0;
  }
}

function markPracticeCompletion() {
  state.practiceCompletions += 1;
  try {
    localStorage.setItem(PRACTICE_COMPLETIONS_KEY, String(state.practiceCompletions));
  } catch (_) {
  }
}

const state = {
  provider: null,
  signer: null,
  account: null,
  contract: null,
  fhevm: null,
  candidates: [],
  lotData: null,
  selectedLotId: null,
  phase: window.ethereum ? 'disconnected' : 'no-wallet',
  error: null,
  draftBid: '',
  cipherPreview: null,
  preparedBid: null,
  reveal: null,
  ownBid: null,
  actionLog: [],
  ledgerOpen: false,
  mode: 'sepolia',
  practice: null,
  practiceSeries: { round: 0, purse: 0, history: [] },
  career: loadCareer(),
  eveningRecorded: false,
  testimonyCopied: false,
  practiceMemory: makeMemory(),
  accusation: null,
  forge: null,
  knifeOpen: false,
  opening: null,
  practiceCompletions: readPracticeCompletions(),
  eveningClose: false,
  renderedFocus: null,
  inspecting: null,
};

const app = document.getElementById('app');

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function shortAddress(address) {
  if (!address || address === ZeroAddress) return 'empty chair';
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function shortHex(value, left = 10, right = 8) {
  if (!value || value === ZERO_HASH) return '—';
  return `${value.slice(0, left)}…${value.slice(-right)}`;
}

function toNumber(value) {
  return typeof value === 'bigint' ? Number(value) : Number(value || 0);
}

function formatTimeRemaining(closeTime) {
  const seconds = Number(closeTime) - Math.floor(Date.now() / 1000);
  if (seconds <= 0) return 'closed to new bids';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${Math.max(1, minutes)}m left`;
}

function isBusy() {
  return ['connecting', 'loading', 'encrypting', 'submitting', 'settling', 'decrypting', 'decrypting-own'].includes(state.phase);
}

function addLog(message) {
  state.actionLog = [message, ...state.actionLog].slice(0, 6);
}

function clearLotArtifacts() {
  state.reveal = null;
  state.eveningClose = false;
  state.ownBid = null;
  state.cipherPreview = null;
  state.preparedBid = null;
  state.actionLog = [];
  state.draftBid = '';
  state.inspecting = null;
  state.accusation = null;
  state.forge = null;
  state.knifeOpen = false;
  state.knifeTarget = null;
  state.knifeBid = '';
  state.knifeBidValid = false;
  state.opening = null;
  stopKnifeLoop();
}

function friendlyError(error) {
  if (!error) return 'Unknown error';
  if (error.code === 'ACTION_REJECTED' || error.code === 4001) return 'The wallet signature was declined.';
  if (error.shortMessage) return error.shortMessage;
  if (error.reason) return error.reason;
  if (error.error?.message) return error.error.message;
  if (error.message) return error.message.replace(/^execution reverted:?\s*/i, '');
  return String(error);
}

function clearValuesFor(result, handle) {
  const values = result?.clearValues || result || {};
  return values[handle] ?? values[handle.toLowerCase()] ?? values[handle.toUpperCase()];
}

function preparedForData(data) {
  if (!data || !state.preparedBid) return null;
  return state.preparedBid.lotId === data.meta.lotId ? state.preparedBid : null;
}

function activeAccount() {
  return state.mode === 'practice' ? PRACTICE_ACCOUNT : state.account;
}

function randomBidOffset(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function clampBid(value) {
  return Math.max(1, Math.min(999, Math.round(value)));
}

function makePaperCipher() {
  const alphabet = '0123456789abcdef';
  let hex = '';
  for (let i = 0; i < 64; i += 1) hex += alphabet[(Math.random() * alphabet.length) | 0];
  return `0x${hex}`;
}

function practiceHouseBids(estimate, round = 1) {
  if (round === 0) {
    // Opening round: the room bids soft so a sensible commission-aware bid
    // can teach a profit before the table turns predatory.
    const count = clampBid(estimate + randomBidOffset(-3, 3));
    const donna = clampBid(estimate + randomBidOffset(-2, 4));
    const gobbo = clampBid(Math.round(estimate * 0.62) + randomBidOffset(-2, 2));
    return [count, donna, gobbo];
  }
  if (round >= 2) {
    // Final round: Donna reaches hard past value — greed becomes the invoice.
    const count = clampBid(estimate + randomBidOffset(-4, 4));
    const donna = clampBid(estimate + (Math.random() < 0.8 ? randomBidOffset(12, 30) : randomBidOffset(4, 10)));
    const gobbo = clampBid(Math.round(estimate * 0.62) + randomBidOffset(-2, 2));
    return [count, donna, gobbo];
  }
  const count = clampBid(estimate + randomBidOffset(-4, 4));
  const donna = clampBid(estimate + (Math.random() < 0.68 ? randomBidOffset(7, 24) : randomBidOffset(-2, 6)));
  const gobbo = clampBid(Math.round(estimate * 0.62) + randomBidOffset(-2, 2));
  return [count, donna, gobbo];
}

function practiceCommissionForRound(estimate, round) {
  // Round one is generous enough to teach profit; round two is ordinary;
  // round three is tight, so chasing Donna's appetite means overpaying.
  const offsets = [9, 5, -2];
  return clampBid(estimate + (offsets[Math.min(round, offsets.length - 1)] ?? 5));
}

const PATRONS = [
  { name: 'The Contessa', house: 'the black lace house' },
  { name: 'Admiral Foscari', house: 'the tide ledger' },
  { name: 'The Abbess of San Zaccaria', house: 'the empty reliquary fund' },
  { name: 'Baron Loredan', house: 'the clocktower cabinet' },
];

function commissionForLot(meta) {
  const estimate = Number(meta?.estimate || 40);
  const offsets = [7, -4, 11, 5, -2, 9];
  const index = Math.abs(Number(meta?.lotId ?? 0)) % offsets.length;
  return clampBid(estimate + offsets[index]);
}

function patronForLot(meta) {
  const index = Math.abs(Number(meta?.lotId ?? 0)) % PATRONS.length;
  return PATRONS[index];
}

function formatSignedDucats(value) {
  const amount = Number(value || 0);
  const sign = amount > 0 ? '+' : amount < 0 ? '−' : '';
  return `${sign}${Math.abs(amount)}d`;
}

function makePracticeTable(round = 0) {
  const nowSec = Math.floor(Date.now() / 1000);
  const practiceLots = deployment.demo.lots.filter((lot) => !lot.verification?.consumed && Number(lot.closeTime || 0) > nowSec);
  const order = tonightOrdering(practiceLots.length);
  const source = practiceLots[order[round % practiceLots.length]] || deployment.demo.lots[0];
  const meta = {
    ...source,
    commission: practiceCommissionForRound(Number(source.estimate || 40), round),
    patron: patronForLot(source),
    closeTime: Math.floor(Date.now() / 1000) + 3600,
  };
  const prestige = /fan|reliquary/i.test(String(meta.title || ''));
  const deal = dealRound({
    estimate: Number(meta.estimate || 40),
    prestige,
    roundIdx: round,
    memory: state.practiceMemory,
    rng: rngForRound(round),
  });
  const houseBids = [deal.rivals.count.bid, deal.rivals.donna.bid, deal.rivals.gobbo.bid];
  return {
    practice: true,
    meta,
    eveningRound: round,
    deal,
    seats: [...source.seats.slice(0, 3), ZeroAddress],
    ciphers: [makePaperCipher(), makePaperCipher(), makePaperCipher(), ZERO_HASH],
    lot: {
      bidCount: 3,
      closeTime: meta.closeTime,
      settled: false,
    },
    bids: [...houseBids, null],
    playerBid: null,
    result: null,
  };
}

function practiceHasBid(data) {
  return !!(data?.practice && data.seats?.[3] === PRACTICE_ACCOUNT && data.ciphers?.[3] && data.ciphers[3] !== ZERO_HASH);
}

function computePracticeResult(bids) {
  let winnerIndex = 0;
  bids.forEach((bid, index) => {
    if (bid > bids[winnerIndex]) winnerIndex = index;
  });
  const secondPrice = Math.max(...bids.filter((_, index) => index !== winnerIndex));
  return { winnerIndex, secondPrice };
}

function practiceOutcome(data, reveal) {
  const valuation = Number(data?.meta?.commission || commissionForLot(data?.meta));
  const price = Number(reveal?.secondPrice || 0);
  const playerBid = Number(data?.bids?.[3] || 0);
  const won = reveal?.winnerIndex === 3;
  const delta = won ? valuation - price : 0;
  const winnerBid = Number(reveal?.allBids?.[reveal.winnerIndex] || 0);
  const tiedHigh = !!reveal?.allBids && reveal.allBids.filter((bid) => bid === winnerBid).length > 1;
  const playerTiedHigh = !won && tiedHigh && playerBid === winnerBid;
  const setPrice = !won && !playerTiedHigh && playerBid === price;
  let headline = `${reveal?.winnerName || 'The table'} won`.toUpperCase();
  let tone = 'neutral';
  const tieNote = tiedHigh ? ` The high number tied — the earliest chair takes it.` : '';
  let summary = `You wrote ${playerBid}d and pay nothing. The object is gone, but your purse is intact.${tieNote}`;

  if (won && delta > 0) {
    headline = 'YOU WON — WITH PROFIT';
    tone = 'good';
    summary = `You wrote ${playerBid}d and paid ${price}d. ${data.meta.patron.name} would have paid ${valuation}d, so the commission earns ${formatSignedDucats(delta)}.`;
  } else if (won && delta === 0) {
    headline = 'YOU WON — BREAK EVEN';
    tone = 'neutral';
    summary = `You wrote ${playerBid}d and paid ${price}d, exactly the ${valuation}d commission. No profit, no loss.`;
  } else if (won) {
    headline = 'YOU WON — BUT OVERPAID';
    tone = 'bad';
    summary = `You wrote ${playerBid}d and paid ${price}d, above the ${valuation}d commission. Victory is not the same as profit.`;
  } else if (playerTiedHigh) {
    headline = 'YOU TIED THE HIGH BID';
    tone = 'neutral';
    summary = `Your ${playerBid}d tied the high number; the earlier chair won.`;
  } else if (setPrice) {
    headline = 'YOU SET THE PRICE';
    tone = 'neutral';
    summary = `Your ${playerBid}d made the winner pay ${price}d, but you do not take the object.`;
  }

  const fines = data?.result?.resolution?.fines?.player || 0;
  let finesNote = '';
  if (fines > 0) finesNote = `Fines cost you ${fines}d of the evening purse.`;
  if (fines < 0) finesNote = `The house paid you ${-fines}d for true evidence.`;
  return { valuation, price, playerBid, won, delta, setPrice, headline, tone, summary, finesNote };
}

function showCharacterIntro(data) {
  if (state.practiceCompletions > 0) return false;
  if (data?.preview) return true;
  return !!(data?.practice && !practiceHasBid(data) && !data.lot.settled);
}

function bidderName(index) {
  return index === 3 ? 'You' : CHARACTERS[index].name;
}

function payerClause(name, amount) {
  return name === 'You' ? `You pay ${amount}d` : `${name} pays ${amount}d`;
}

function winnerPaysText(reveal) {
  return payerClause(reveal.winnerName, reveal.secondPrice);
}

function buildCausalVerdict(bids, result) {
  if (!bids || !result) return null;
  const winnerIndex = result.winnerIndex;
  const winnerBid = bids[winnerIndex];
  const secondPrice = Number(result.secondPrice);
  const tiedHighIndexes = bids
    .map((bid, index) => ({ bid, index }))
    .filter(({ bid }) => bid === winnerBid)
    .map(({ index }) => index);
  const runnerIndex = bids.findIndex((bid, index) => index !== winnerIndex && bid === secondPrice);
  const winnerName = bidderName(winnerIndex);
  const runnerName = runnerIndex >= 0 ? bidderName(runnerIndex) : 'The table';
  const playerBid = bids[3];
  const lines = [];

  if (tiedHighIndexes.length > 1) {
    const tiedNames = tiedHighIndexes.map(bidderName).join(' and ');
    lines.push(`${tiedNames} tied at ${winnerBid}d.`);
    lines.push(`${winnerName} wins because the earliest chair breaks the tie.`);
    lines.push(`The price is ${secondPrice}d — the tied high number itself.`);
  } else {
    lines.push(`${winnerName} wrote highest: ${winnerBid}d.`);
    lines.push(`${runnerName} set the price at ${secondPrice}d.`);
    lines.push(`${payerClause(winnerName, secondPrice)}, not ${winnerBid}d.`);
  }

  let playerLine = '';
  if (winnerIndex === 3) {
    playerLine = `Your ${playerBid}d won; you pay the runner-up, not your own number.`;
  } else if (tiedHighIndexes.includes(3)) {
    playerLine = `Your ${playerBid}d tied the high number; the earlier chair won.`;
  } else if (playerBid === secondPrice) {
    playerLine = `Your ${playerBid}d set the price without winning.`;
  } else if (playerBid < secondPrice) {
    playerLine = `Your ${playerBid}d was below the price-setting bid.`;
  } else {
    playerLine = `Your ${playerBid}d was strong, but not highest.`;
  }

  return { winnerBid, secondPrice, runnerIndex, tie: tiedHighIndexes.length > 1, lines, playerLine };
}

function perfectSealReaction(reveal) {
  if (!reveal) return null;
  if (reveal.winnerIndex === 3) {
    return { speaker: 'Gobbo', line: 'No paper to bend. Only arithmetic.' };
  }
  if (reveal.winnerIndex === 1) {
    return { speaker: 'Donna', line: 'Even mathematics kneels to appetite.' };
  }
  if (reveal.winnerIndex === 0) {
    return { speaker: 'Count', line: 'At last, a room as honest as arithmetic.' };
  }
  return { speaker: 'Gobbo', line: 'No paper to bend. So I bent the number.' };
}

function practiceReactions(data, reveal) {
  if (!data || !reveal) return [];
  const winnerIndex = reveal.winnerIndex;
  const playerBid = data.bids?.[3];
  const estimate = Number(data.meta?.estimate || 0);

  if (winnerIndex === 3) {
    if (Math.abs(playerBid - estimate) <= 4) {
      return [
        { speaker: 'Count Veridio', line: 'You listened to the object.' },
        { speaker: 'Il Gobbo', line: 'Careful. You bid like a knife.' },
      ];
    }
    if (playerBid > estimate + 6) {
      return [
        { speaker: 'Donna Superba', line: 'At last, somebody understands glory.' },
        { speaker: 'Count Veridio', line: 'Glory still receives an invoice.' },
      ];
    }
    return [
      { speaker: 'Il Gobbo', line: 'Low hands can carry sharp envelopes.' },
      { speaker: 'Donna Superba', line: 'A timid victory is still a victory.' },
    ];
  }

  if (winnerIndex === 1) {
    return [
      { speaker: 'Donna Superba', line: 'Worth is what the room remembers.' },
      { speaker: 'Count Veridio', line: 'The room will remember the invoice.' },
    ];
  }
  if (winnerIndex === 0) {
    return [
      { speaker: 'Count Veridio', line: 'A thing has a price. I merely listened.' },
      { speaker: 'Donna Superba', line: 'Arithmetic dressed as victory. How pale.' },
    ];
  }
  return [
    { speaker: 'Il Gobbo', line: 'Low hands still carry sharp envelopes.' },
    { speaker: 'Count Veridio', line: 'Exactness is its own vanity.' },
  ];
}

function renderVerdictBreakdown(causal, reactions, contrastClass = '') {
  if (!causal) return '';
  const reactionHtml = reactions?.length ? `
    <div class="verdict-reactions">
      ${reactions.map(({ speaker, line }) => {
        const shortSpeaker = speaker.replace(' Veridio', '').replace(' Superba', '').replace('Il ', '');
        return `<q><b>${escapeHtml(shortSpeaker)}:</b> ${escapeHtml(line)}</q>`;
      }).join('')}
    </div>` : '';
  return `
    <div class="verdict-breakdown ${contrastClass}" role="group" aria-label="Why this verdict happened">
      <div class="verdict-cause">
        <span>clerk's reading</span>
        <p>${escapeHtml(causal.lines.join(' '))}</p>
        <p class="player-cause">${escapeHtml(causal.playerLine)}</p>
      </div>
      ${reactionHtml}
    </div>
  `;
}


// Perfect-table tell pools. At the sealed table there is nothing to steal —
// posture leaks confidence and appetite, never numbers, and the leak is real:
// it was fixed at seed time against the encrypted bid itself.
const CHAIN_TELLS = {
  count: {
    strong: [
      'He unfolds and refolds his cuff exactly once — settled, certain.',
      'He meets your eyes through the white mask: measuring.',
    ],
    weak: [
      'He fingers the wax of his own envelope, unsatisfied.',
      'He glances at the lot a second time, then away.',
    ],
  },
  donna: {
    strong: [
      'She fans herself fast — the fan never lies about wanting.',
      'She leans forward over the table, hungry.',
    ],
    weak: [
      'She fans herself slow, barely interested.',
      'She sighs at the lot like a creditor.',
    ],
  },
  gobbo: {
    strong: [
      'He smiles at his own sealed envelope like a man already counting winnings.',
      'He sits too still — the stillness of a trap already set.',
    ],
    weak: [
      'He keeps recounting on his fingers, dissatisfied.',
      'He eyes the appraisal board and shakes his hood once.',
    ],
  },
};

function chainTonight(data, rivalId, lotMeta) {
  const performance = lotMeta?.performance?.[rivalId];
  if (!performance) return null;
  const pool = CHAIN_TELLS[rivalId]?.[performance.posture === 'strong' ? 'strong' : 'weak'];
  if (!pool) return null;
  const seed = (Number(lotMeta.lotId) || 0) * 7 + rivalId.length;
  const lines = [pool[seed % pool.length]];
  if (performance.prestigeHungry) {
    lines.push('This is a name-making lot, and she knows it — the fan barely rests.');
  }
  return lines;
}

function renderInspectCard(data) {
  const inspecting = state.inspecting;
  if (!inspecting || !data) return '';

  if (inspecting.kind === 'lot') {
    const patron = data.meta.patron || patronForLot(data.meta);
    const valuation = Number(data.meta.commission || commissionForLot(data.meta));
    const lot3dKey = lotKeyFor(data.meta);
    const objectVisual = lot3dKey
      ? `<div class="inspect-object-3d" data-lot3d-key="${lot3dKey}">
          ${lotArtFor(data.meta) ? `<img class="inspect-object-art" src="${lotArtFor(data.meta)}" alt="" aria-hidden="true" />` : ''}
          <span class="inspect-object-hint">the object itself — drag to examine</span>
        </div>`
      : (lotArtFor(data.meta) ? `<img class="inspect-object-art" src="${lotArtFor(data.meta)}" alt="" aria-hidden="true" />` : '');
    return `
      <aside class="document-card inspect-card inspect-lot" aria-label="Lot detail">
        <button class="inspect-close" data-action="close-inspect" aria-label="Close lot detail">×</button>
        ${objectVisual}
        <span class="card-kicker">lot ${displayLotNumeral(data)} · catalogue note</span>
        <strong>${escapeHtml(data.meta.title || 'A sealed lot')}</strong>
        <p>${escapeHtml(data.meta.note || 'The clerk has no further provenance.')}</p>
        <div class="inspect-facts">
          <div><span>appraisal</span><strong>${data.meta.estimate ?? '—'}d</strong></div>
          <div><span>${escapeHtml(patron.name)}</span><strong>${valuation}d</strong></div>
        </div>
        <em>Appraisal is the clerk’s estimate. The commission is what your patron will pay; profit lives in the difference.</em>
      </aside>
    `;
  }

  const character = CHARACTERS[inspecting.index];
  if (!character) return '';
  const rivalId = RIVALS[inspecting.index]?.id;
  const dealt = state.practice?.deal?.rivals?.[rivalId];
  const roundLive = !!(state.mode === 'practice' && dealt && !state.practice?.lot?.settled);
  // watching is the game: tonight's behavior leaks the envelope's posture.
  // the crack sign never lies — uncertainty lives in what you didn't see.
  const chainLive = !roundLive && state.mode !== 'practice' && data?.meta?.performance && !data?.lot?.settled;
  const chainLines = chainLive ? chainTonight(data, rivalId, data.meta) : null;
  const tonight = roundLive
    ? `<div class="tonight-tells">
        <span class="card-kicker">tonight, if you watch</span>
        ${dealt.tells.map((tell) => `<p class="tell-line">${escapeHtml(tell)}</p>`).join('')}
        ${dealt.crackSeen ? '<p class="tell-crack">There is a hairline crack in his wax — the seal has been opened once already.</p>' : ''}
      </div>`
    : chainLines
      ? `<div class="tonight-tells">
          <span class="card-kicker">tonight, if you watch</span>
          ${chainLines.map((tell) => `<p class="tell-line">${escapeHtml(tell)}</p>`).join('')}
          <p class="tell-sealed">There is no crack to find at this table — only behavior. The mathematics sees to it.</p>
        </div>`
      : '';
  const habits = [
    'He checks the appraisal before reaching for ink. Discipline keeps profit intact, but discipline can still lose to appetite.',
    'She reaches past value because winning is the performance. The fan never lies about wanting — watch it.',
    'He studies paper and low exact numbers. Watch whether he eyes the lot, or the clerk’s box.',
  ];
  return `
    <aside class="document-card inspect-card inspect-opponent" aria-label="Opponent detail">
      <button class="inspect-close" data-action="close-inspect" aria-label="Close opponent detail">×</button>
      <img class="inspect-object-art is-portrait" src="${character.image}" alt="" aria-hidden="true" />
      <span class="card-kicker">${escapeHtml(character.epithet)}</span>
      <strong>${escapeHtml(character.name)}</strong>
      <q>“${escapeHtml(character.voice)}”</q>
      <p>${escapeHtml(habits[inspecting.index] || character.tell)}</p>
      ${tonight}
      <div class="inspect-facts">
        <div><span>behavior</span><strong>${escapeHtml(character.action)}</strong></div>
        <div><span>table read</span><strong>${escapeHtml(character.read)}</strong></div>
      </div>
    </aside>
  `;
}

function deriveFocus(data) {
  if (state.ledgerOpen) return 'proof';
  if (state.inspecting) return state.inspecting.kind === 'opponent' ? `opponent-${state.inspecting.index}` : 'lot';
  if (state.reveal) return 'verdict';
  if (state.mode === 'practice') {
    if (!data) return 'room';
    if (data.lot?.settled || practiceHasBid(data)) return 'envelope';
    return 'chair';
  }
  if (!state.account) return 'room';
  if (preparedForData(data)) return 'envelope';
  if (data?.lot?.settled) return 'verdict';
  if (data && evaluateLot(data, state.account).canBid) return 'chair';
  return 'room';
}

function lotArtFor(meta) {
  const title = String(meta?.title || '').toLowerCase();
  if (title.includes('astrolabe')) return astrolabeArtUrl;
  if (title.includes('fan')) return fanArtUrl;
  if (title.includes('reliquary')) return reliquaryArtUrl;
  if (title.includes('clock')) return clockArtUrl;
  return null;
}

function lotGlyph(meta) {
  const title = String(meta?.title || '').toLowerCase();
  if (title.includes('astrolabe')) return '✶';
  if (title.includes('fan')) return '◠';
  if (title.includes('reliquary')) return '†';
  if (title.includes('clock')) return 'XIII';
  return 'V';
}

function renderCommissionCard(data) {
  if (!data || data.preview || (!data.practice && !state.account)) return '';
  const valuation = Number(data.meta.commission || commissionForLot(data.meta));
  const patron = data.meta.patron || patronForLot(data.meta);
  return `
    <aside class="document-card commission-card" aria-label="Private commission">
      <span class="card-kicker">commission</span>
      <strong>${escapeHtml(patron.name)} will pay ${valuation}d</strong>
    </aside>
  `;
}

function renderPracticeBidTable(reveal) {
  if (!reveal?.allBids) return '';
  return `
    <div class="practice-bid-table" role="table" aria-label="Opened practice bids">
      ${reveal.allBids.map((bid, index) => `
        <div class="${index === reveal.winnerIndex ? 'is-winner' : ''}" role="row">
          <span role="cell">${escapeHtml(bidderName(index))}</span>
          <strong role="cell">${escapeHtml(bid)}d</strong>
        </div>
      `).join('')}
    </div>
  `;
}


function renderRoundEvents(resolution) {
  if (!resolution?.events?.length) return '';
  const lines = [];
  for (const event of resolution.events) {
    if (event.type === 'player-caught') {
      lines.push(`<p class="event-line is-bad">The room saw the knife. The clerk restores the envelope, strikes your bid — and fines you ${event.fine}d.</p>`);
    } else if (event.type === 'opponent-caught') {
      const name = CHARACTERS[RIVALS.findIndex((r) => r.id === event.id)]?.name || event.id;
      lines.push(`<p class="event-line is-good">The wax proves the swap — ${escapeHtml(name)}'s bid is void, the house fines him. Your evidence earns ${event.reward}d.</p>`);
    } else if (event.type === 'false-accusation') {
      const name = CHARACTERS[RIVALS.findIndex((r) => r.id === event.id)]?.name || event.id;
      lines.push(`<p class="event-line is-bad">${escapeHtml(name)}'s envelope verifies clean. The false naming costs you ${event.fine}d — and he will remember it.</p>`);
    } else if (event.type === 'player-forgery-applied' && !resolution.voided?.player) {
      lines.push(`<p class="event-line is-sharp">The knife's work stands — the envelope opened to your number, and no one verified it.</p>`);
    }
  }
  return lines.length ? `<div class="verdict-events">${lines.join('')}</div>` : '';
}

function renderReadingFeedback(data) {
  const deal = data?.deal;
  if (!deal) return '';
  const reads = readingLines(deal);
  return `
    <div class="verdict-reads">
      <span class="card-kicker">tonight's reads</span>
      ${reads.map((read) => {
        const index = RIVALS.findIndex((r) => r.id === read.id);
        return `<p class="read-line"><b>${escapeHtml(CHARACTERS[index]?.name || read.id)}:</b> ${escapeHtml(read.text)} — the envelope said ${read.bid}d.${read.tampered ? ' <em>And it was not the number he first wrote.</em>' : ''}</p>`;
      }).join('')}
    </div>
  `;
}

function renderPracticeVerdictCard(data, reveal) {
  const outcome = practiceOutcome(data, reveal);
  const causal = buildCausalVerdict(reveal.allBids, data.result);
  const reactions = practiceReactions(data, reveal);
  const round = Math.min(PRACTICE_EVENING_LENGTH, state.practiceSeries.round + 1);
  const eveningComplete = round >= PRACTICE_EVENING_LENGTH;
  const patron = data.meta.patron || patronForLot(data.meta);
  const priceLabel = outcome.won ? 'You pay' : `${reveal.winnerName} pays`;
  const deltaLabel = outcome.won ? (outcome.delta > 0 ? 'profit' : outcome.delta === 0 ? 'break even' : 'loss') : 'your purse';
  const nextAction = eveningComplete
    ? '<button class="wax-button" data-action="evening-close">Tally the evening</button>'
    : '<button class="wax-button secondary" data-action="next-practice-lot">Next practice lot</button>';

  return `
    <section class="verdict-document ${outcome.tone}" aria-label="Practice verdict">
      <div class="verdict-document-head">
        <span>paper verdict · round ${round}/${PRACTICE_EVENING_LENGTH}</span>
        <strong>${escapeHtml(outcome.headline)}</strong>
      </div>
      <div class="verdict-body-grid">
        <div class="verdict-hero ${outcome.won ? 'is-result' : ''}">
          ${outcome.won
            ? `<span>${deltaLabel}</span>
          <strong>${formatSignedDucats(outcome.delta)}</strong>
          <em>you paid ${escapeHtml(reveal.secondPrice)}d of a ${outcome.valuation}d commission</em>`
            : `<span>${escapeHtml(priceLabel)}</span>
          <strong>${escapeHtml(reveal.secondPrice)}d</strong>
          <em>you wrote ${escapeHtml(outcome.playerBid)}d</em>`}
        </div>
        <div class="verdict-facts">
          <div><span>commission</span><strong>${outcome.valuation}d</strong></div>
          <div><span>auction price</span><strong>${escapeHtml(reveal.secondPrice)}d</strong></div>
          <div><span>evening purse</span><strong>${formatSignedDucats(state.practiceSeries.purse)}</strong></div>
        </div>
      </div>
      <p class="verdict-summary">${escapeHtml(outcome.summary)}</p>
      ${renderRoundEvents(data.result?.resolution)}
      ${renderReadingFeedback(data)}
      ${outcome.finesNote ? `<p class="verdict-fines-note">${escapeHtml(outcome.finesNote)}</p>` : ''}
      <details class="verdict-details">
        <summary>Why this happened</summary>
        ${renderVerdictBreakdown(causal, reactions)}
        ${renderPracticeBidTable(reveal)}
      </details>
      <div class="verdict-actions">
        ${nextAction}
      </div>
    </section>
  `;
}


function inferenceLine(data, reveal, evaluation) {
  const price = Number(reveal.secondPrice || 0);
  const userSeat = evaluation?.userSeat ?? -1;
  const userWon = userSeat >= 0 && reveal.winnerIndex === userSeat;
  if (userWon) {
    return `You set the ceiling; someone here wrote ${price}d and made your price. Whose hand it was, the room will never know — their envelope is uncomputable, even to the clerk.`;
  }
  return `Someone wrote ${price}d — the number that set the price. It was not read out, it never will be. At the paper table you would know exactly who; here you only know it was not the winner.`;
}

function renderPerfectVerdictCard(data, reveal, evaluation) {
  const userSeat = evaluation?.userSeat ?? -1;
  const userInLot = userSeat >= 0;
  const userWon = userInLot && reveal.winnerIndex === userSeat;
  if (userInLot) {
    const recordKey = `seal-${data.meta.lotId}-${reveal.winnerIndex}`;
    if (state.sealRecordKey !== recordKey) {
      state.sealRecordKey = recordKey;
      state.career = recordSealResult(state.career, userWon);
      saveCareer(state.career);
    }
  }
  const valuation = commissionForLot(data?.meta);
  const patron = patronForLot(data?.meta);
  const delta = userWon ? valuation - Number(reveal.secondPrice) : null;
  const headline = userWon
    ? (delta > 0 ? 'YOU WON — WITH PROFIT' : delta === 0 ? 'YOU WON — BREAK EVEN' : 'YOU WON — BUT OVERPAID')
    : `${reveal.winnerName} WON`.toUpperCase();
  const tone = userWon ? (delta > 0 ? 'good' : delta === 0 ? 'neutral' : 'bad') : 'neutral';
  const reaction = perfectSealReaction(reveal);
  const paymentLabel = userWon ? 'You pay' : `${reveal.winnerName} pays`;

  return `
    <section class="verdict-document perfect ${tone}" aria-label="Perfect Seal verdict">
      <div class="verdict-document-head">
        <span>public verdict · perfect seal</span>
        <strong>${escapeHtml(headline)}</strong>
      </div>
      <div class="verdict-body-grid">
        <div class="verdict-hero">
          <span>${escapeHtml(paymentLabel)}</span>
          <strong>${escapeHtml(reveal.secondPrice)}d</strong>
          <em>the runner-up set the price</em>
        </div>
        <div class="verdict-facts">
          ${userWon ? `<div><span>commission</span><strong>${valuation}d</strong></div>
          <div><span>${delta > 0 ? 'profit' : delta === 0 ? 'break even' : 'loss'}</span><strong>${formatSignedDucats(delta)}</strong></div>` : ''}
          <div><span>publicly opened</span><strong>winner + price</strong></div>
          <div><span>still sealed</span><strong>losing numbers</strong></div>
        </div>
      </div>
      <p class="verdict-summary">Public decryption opened only the winner and second price. The losing ciphertexts remain sealed.</p>
      <p class="verdict-inference">${escapeHtml(inferenceLine(data, reveal, evaluation))}</p>
      ${reaction ? `<div class="perfect-reaction"><q><b>${escapeHtml(reaction.speaker)}:</b> ${escapeHtml(reaction.line)}</q></div>` : ''}
      <div class="verdict-actions">
        <button class="wax-button secondary" data-action="copy-seal-testimony">${state.testimonyCopied ? 'Copied — paste it anywhere' : 'Copy the testimony'}</button>
        ${evaluation?.userHasBid ? `<button class="wax-button secondary" data-action="decrypt-own" ${isBusy() ? 'disabled' : ''}>${state.phase === 'decrypting-own' ? 'Signing…' : 'Verify my bid'}</button>` : ''}
        <button class="wax-button quiet" data-action="refresh" ${isBusy() ? 'disabled' : ''}>Inspect table</button>
      </div>
      ${state.ownBid !== null ? `<div class="dock-proof">your ACL plaintext: <strong>${escapeHtml(state.ownBid)}d</strong></div>` : ''}
    </section>
  `;
}

function render() {
  const previousScene = document.querySelector('.auction-scene');
  const previousFocus = state.renderedFocus;
  const previousFrame = previousScene ? (() => {
    const computed = getComputedStyle(previousScene);
    return {
      transform: computed.transform,
      transformOrigin: computed.transformOrigin,
      opacity: computed.opacity,
      filter: computed.filter,
    };
  })() : null;
  const sceneData = getSceneData();
  const practiceMode = state.mode === 'practice';
  const connected = !!state.account && !practiceMode;
  const chainLabel = practiceMode ? 'practice table' : connected ? 'Sepolia' : 'not connected';
  const focus = deriveFocus(sceneData);
  const ruleText = practiceMode
    ? 'write one number · highest wins · winner pays runner-up · paper can open'
    : 'write one number · highest wins · winner pays runner-up · losers stay sealed';
  app.innerHTML = `
    <div class="seal-stage focus-${focus} ${connected ? 'is-connected' : ''} ${practiceMode ? 'is-practice' : ''} ${sceneData?.lot?.settled ? 'is-settled' : ''}">
      <img class="backdrop backdrop-wide" src="${tableUrl}" alt="" aria-hidden="true" />
      <div class="stage-shade" aria-hidden="true"></div>
      <div class="candle-haze" aria-hidden="true"></div>

      <header class="stage-topline">
        <a class="brand" href="./" aria-label="Vickrey Perfect Seal home">
          <span class="brand-mark">V</span>
          <span><strong>VICKREY</strong><small>The Perfect Seal</small></span>
        </a>
        <div class="rule-placard" role="note" aria-label="Auction rule">${ruleText}</div>
        <div class="network-strip">
          <button class="mute-toggle" data-action="toggle-mute" aria-label="${isMuted() ? 'Unmute room audio' : 'Mute room audio'}" aria-pressed="${isMuted()}" title="${isMuted() ? 'Unmute' : 'Mute'}">${isMuted() ? '◌' : '♪'}</button>
          <span class="chain-pill"><span class="live-dot ${connected ? 'on' : ''}"></span>${chainLabel}</span>
          ${practiceMode ? '' : `<button class="contract-seal" data-action="copy-contract" title="Copy contract address">
            ${shortAddress(CONTRACT_ADDRESS)}
          </button>`}
        </div>
      </header>

      ${renderScene(sceneData)}
      ${renderWelcome()}
      ${renderInspectCard(sceneData)}
      ${renderLedger(sceneData)}
      <button class="ledger-toggle" data-action="toggle-ledger" aria-expanded="${state.ledgerOpen ? 'true' : 'false'}" ${state.ledgerOpen ? 'hidden' : ''}>
        Evidence
      </button>
      ${renderDock(sceneData)}
      <div class="zama-disclaimer">This project is not audited, endorsed or operated by Zama. Use at your own risk.</div>
    </div>
  `;
  state.renderedFocus = focus;
  if (previousFrame && previousFocus && previousFocus !== focus && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const scene = document.querySelector('.auction-scene');
    if (scene) {
      scene.style.transition = 'none';
      scene.style.transform = previousFrame.transform === 'none' ? 'scale(1)' : previousFrame.transform;
      scene.style.transformOrigin = previousFrame.transformOrigin;
      scene.style.opacity = previousFrame.opacity;
      scene.style.filter = previousFrame.filter === 'none' ? '' : previousFrame.filter;
      scene.getBoundingClientRect();
      requestAnimationFrame(() => {
        if (!scene.isConnected) return;
        scene.style.transition = '';
        scene.style.transform = '';
        scene.style.transformOrigin = '';
        scene.style.opacity = '';
        scene.style.filter = '';
      });
    }
  }
  requestAnimationFrame(() => {
    syncStageMeasurements();
    animateScrambles();
    hydrateLot3d();
  });
}

function syncStageMeasurements() {
  const dock = document.querySelector('.action-dock');
  const height = dock ? Math.ceil(dock.getBoundingClientRect().height) : 96;
  document.documentElement.style.setProperty('--dock-height', `${height}px`);
}


// Fresh lots first: directed performances with time still on the clock.
// Expired seed history stays in the record but never greets a visitor.
function pickFreshLot(lots) {
  const now = Math.floor(Date.now() / 1000);
  const live = (lot) => !lot.verification?.consumed && Number(lot.closeTime || 0) > now;
  return lots.find((lot) => lot.directed && live(lot))
    || lots.find((lot) => live(lot))
    || lots.find((lot) => !lot.verification?.consumed)
    || lots[0];
}

function getSceneData() {
  if (state.mode === 'practice') return state.practice;
  if (state.account) return state.lotData;
  const firstLot = pickFreshLot(deployment.demo.lots);
  if (!firstLot) return null;
  return {
    preview: true,
    meta: firstLot,
    seats: firstLot.seats,
    ciphers: [0, 1, 2, 3].map((seat) => firstLot.houseBidCiphers?.find((bid) => bid.seat === seat)?.cipher || ZERO_HASH),
    lot: {
      bidCount: firstLot.seededBidCount || 0,
      closeTime: firstLot.closeTime || 0,
      settled: false,
    },
  };
}

function lotNumeral(lotId) {
  return ['I', 'II', 'III', 'IV', 'V', 'VI'][Number(lotId)] || `№${Number(lotId) + 1}`;
}

function displayLotNumeral(data) {
  // Practice evenings number their own three commissions I/II/III — the
  // chain's lot ids would otherwise open every evening on Lot II.
  if (data?.practice) {
    const round = Number(data.eveningRound ?? state.practiceSeries?.round ?? 0);
    return ['I', 'II', 'III', 'IV'][round] || `№${round + 1}`;
  }
  return lotNumeral(data?.meta?.lotId ?? 0);
}

function cipherGlyphs(cipher) {
  if (!cipher || cipher === ZERO_HASH) return '························';
  const alphabet = 'ΞΨΩΦΔΛΣ∴◆◇╳⌁⊹×+';
  let out = '';
  for (let i = 2; i < Math.min(cipher.length, 64); i += 2) {
    out += alphabet[parseInt(cipher.slice(i, i + 2), 16) % alphabet.length];
  }
  return (out + out + out).slice(0, 24);
}

function describeSeat(data, index) {
  const character = CHARACTERS[index];
  const seat = data?.seats?.[index] || ZeroAddress;
  const cipher = data?.ciphers?.[index] || ZERO_HASH;
  const isOpen = seat === ZeroAddress;
  const account = activeAccount();
  const isUser = !!(account && seat.toLowerCase() === account.toLowerCase());
  const hasBid = !!cipher && cipher !== ZERO_HASH;
  const isWinner = state.reveal?.winnerIndex === index;
  const name = index === 3
    ? (isUser ? 'You' : isOpen ? 'Chair 04' : 'Fourth seat')
    : character.name;
  const status = hasBid
    ? (data?.practice ? 'paper seal closed' : 'cipher committed')
    : isOpen
      ? (data?.preview ? 'open at seed' : 'empty chair')
      : 'awaiting seal';

  return { character, seat, cipher, isOpen, isUser, hasBid, isWinner, name, status };
}

// the clerk's voice — live when the service is up, prebaked when not.
// prefetch starts at boot so generation latency is hidden behind arrival.
if (state.career?.name && state.career?.evenings >= 1) {
  prefetchClerkLine('returning', state.career.name);
}

let clerkGreetedThisSession = false;
function greetReturningPlayer() {
  if (clerkGreetedThisSession) return;
  const career = state.career;
  if (!career?.name || !(career.evenings >= 1)) return;
  clerkGreetedThisSession = true;
  // a beat after the room sounds, so the line lands in the ambience
  setTimeout(() => speakClerk('returning', career.name), 1400);
}

function welcomeVisible() {
  if (state.welcomeDismissed) return false;
  try {
    if (localStorage.getItem('vickrey-seated')) return false;
  } catch { /* private mode */ }
  return true;
}

function dismissWelcome() {
  state.welcomeDismissed = true;
  try { localStorage.setItem('vickrey-seated', '1'); } catch { /* private mode */ }
}

// cold-visitor framing: one read that says what this is, what you do,
// and why the seal matters — then the room itself teaches the rest.
function renderWelcome() {
  if (!welcomeVisible()) return '';
  return `
    <div class="welcome-veil" role="dialog" aria-modal="true" aria-label="Welcome to the Perfect Seal table">
      <div class="welcome-card document-card">
        <span class="welcome-kicker">a sealed-bid auction in candlelight</span>
        <h2 class="welcome-title">The Perfect Seal</h2>
        <div class="welcome-facts" role="list">
          <div class="welcome-fact" role="listitem" style="--fact-i:0">
            <svg class="fact-glyph" viewBox="0 0 32 32" aria-hidden="true">
              <rect x="4" y="9" width="24" height="15" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/>
              <path d="M4 11 L16 19 L28 11" fill="none" stroke="currentColor" stroke-width="1.6"/>
              <circle cx="16" cy="16.5" r="2.6" fill="currentColor" opacity="0.85"/>
            </svg>
            <span>write <strong>one secret number</strong></span>
          </div>
          <div class="welcome-fact" role="listitem" style="--fact-i:1">
            <svg class="fact-glyph" viewBox="0 0 32 32" aria-hidden="true">
              <ellipse cx="16" cy="11" rx="9" ry="3.4" fill="none" stroke="currentColor" stroke-width="1.6"/>
              <path d="M7 11 v5 c0 1.9 4 3.4 9 3.4 s9 -1.5 9 -3.4 v-5" fill="none" stroke="currentColor" stroke-width="1.6"/>
              <path d="M7 16 v5 c0 1.9 4 3.4 9 3.4 s9 -1.5 9 -3.4 v-5" fill="none" stroke="currentColor" stroke-width="1.6"/>
            </svg>
            <span>highest wins — pays the <strong>runner-up's</strong> price</span>
          </div>
          <div class="welcome-fact" role="listitem" style="--fact-i:2">
            <svg class="fact-glyph" viewBox="0 0 32 32" aria-hidden="true">
              <path d="M16 6 c5 0 8 3.2 8 7.2 c0 3.2 -2 5.2 -3.4 6.8 l1.6 6 -3.2 -1.8 -3 1.8 -3 -1.8 -3.2 1.8 1.6 -6 c-1.4 -1.6 -3.4 -3.6 -3.4 -6.8 c0 -4 3 -7.2 8 -7.2 z" fill="none" stroke="currentColor" stroke-width="1.6"/>
              <path d="M11.5 13.5 L20.5 13.5 M12.5 16.5 L19.5 16.5" stroke="currentColor" stroke-width="1.3" opacity="0.7"/>
            </svg>
            <span>losing seals <strong>never open</strong> — ever</span>
          </div>
        </div>
        <p class="welcome-goal">three lots an evening · the patrons are watching · paper opens every envelope — that is the lesson</p>
        <div class="welcome-actions">
          <button class="wax-button" data-action="welcome-practice">Practice free — paper table</button>
          <button class="wax-button secondary" data-action="welcome-enter">Just let me look around</button>
        </div>
      </div>
    </div>
  `;
}

function renderScene(data) {
  return `
    <main class="auction-scene ${data?.preview ? 'is-preview' : ''} ${data?.practice ? 'is-practice' : ''}" aria-label="Perfect Seal auction table">
      <div class="opponent-row" role="group" aria-label="Opponents">
        ${[0, 1, 2].map((index) => renderOpponent(data, index)).join('')}
      </div>
      <div class="table-space">
        <div class="table-rim" aria-hidden="true"></div>
        <div class="table-felt" aria-hidden="true"></div>
        ${renderLotTag(data)}
        ${renderCommissionCard(data)}
        ${[0, 1, 2, 3].map((index) => renderSeatObject(data, index)).join('')}
        <span class="cipher-whisper" aria-hidden="true">the clerk's shorthand — unreadable at the table</span>
      </div>
    </main>
  `;
}


function crackEvidence(data, index) {
  if (!data?.practice || data?.lot?.settled || state.reveal?.practice) return false;
  const rivalId = RIVALS[index]?.id;
  return !!(rivalId && data?.deal?.rivals?.[rivalId]?.crackSeen);
}

function renderOpponent(data, index) {
  const seat = describeSeat(data, index);
  const introduce = showCharacterIntro(data);
  const isLoser = !!(state.reveal && seat.hasBid && !seat.isWinner);
  const isSpeaking = state.speakingName === seat.character.name;
  const rivalId = RIVALS[index]?.id;
  const dealt = data?.practice && !data?.lot?.settled ? data?.deal?.rivals?.[rivalId] : null;
  const chainPerf = !dealt && !data?.practice && !data?.lot?.settled ? data?.meta?.performance?.[rivalId] : null;
  const chainAnim = chainPerf ? (rivalId === 'gobbo' ? (chainPerf.posture === 'strong' ? 'hood-smile' : 'hood-low') : RIVALS[index]?.visual?.[chainPerf.posture === 'strong' ? 'strong' : 'weak']) : null;
  const tellAnim = dealt?.anim ? `tell-${dealt.anim}` : chainAnim ? `tell-${chainAnim}` : '';
  const attentive = state.draftBid && !data?.lot?.settled && data?.practice ? 'is-attentive' : '';
  return `
    <figure class="opponent opponent-${index} ${seat.hasBid ? 'is-sealed' : ''} ${seat.isWinner ? 'is-winner' : ''} ${isLoser ? 'is-loser' : ''} ${isSpeaking ? 'is-speaking' : ''} ${introduce ? 'is-introduced' : ''} ${tellAnim} ${attentive}">
      <div class="mask-frame">
        <img src="${seat.character.image}" alt="${escapeHtml(seat.character.name)}" />
      </div>
      <figcaption>
        <strong>${escapeHtml(seat.character.name)}</strong>
        <span>${escapeHtml(seat.character.read)}</span>
        ${introduce ? `<em class="opponent-action">“${escapeHtml(seat.character.voice)}”</em>` : ''}
      </figcaption>
      <button class="inspect-hit" data-action="inspect-opponent" data-opponent-index="${index}" aria-label="Inspect ${escapeHtml(seat.character.name)}"></button>
    </figure>
  `;
}

function renderLotTag(data) {
  if (!data) {
    return `
      <div class="lot-tag document-card is-loading">
        <span class="lot-glyph" aria-hidden="true">V</span>
        <div class="lot-copy">
          <span>clerk reading</span>
          <strong>The candles are being lit.</strong>
          <em>Sepolia evidence is loading.</em>
        </div>
      </div>
    `;
  }

  const count = data.preview ? data.meta.seededBidCount : toNumber(data.lot.bidCount);
  const timing = data.practice ? 'practice · no chain' : data.preview ? 'demo preview' : data.lot.settled ? 'settled' : formatTimeRemaining(data.lot.closeTime);
  const art = lotArtFor(data.meta);
  return `
    <div class="lot-tag document-card" title="${escapeHtml(data.meta.note || '')}">
      ${art ? `<span class="lot-art" aria-hidden="true"><img src="${art}" alt="" /></span>` : `<span class="lot-glyph" aria-hidden="true">${escapeHtml(lotGlyph(data.meta))}</span>`}
      <div class="lot-copy">
        <span>Lot ${displayLotNumeral(data)} · ${count}/4 seals</span>
        <strong>${escapeHtml(data.meta.title || 'A sealed lot')}</strong>
        <em>appraisal ${data.meta.estimate ?? '—'}d · the clerk's guess${data.practice ? '' : ` · ${timing}`}</em>
        ${data.meta.note ? `<small class="lot-note">${escapeHtml(data.meta.note)}</small>` : ''}
      </div>
      <button class="inspect-hit" data-action="inspect-lot" aria-label="Inspect ${escapeHtml(data.meta.title || 'this lot')}"></button>
    </div>
  `;
}

function renderSeatObject(data, index) {
  const seat = describeSeat(data, index);

  if (seat.isOpen) {
    const prepared = index === 3 ? preparedForData(data) : null;
    if (prepared) {
      return `
        <div class="seat-place seat-${index} is-prepared">
          <div class="envelope-object is-unsigned" role="img" aria-label="Prepared cipher for ${prepared.amount} ducats, not yet signed">
            <span class="envelope-flap" aria-hidden="true"></span>
            <span class="cipher-strip" aria-hidden="true"><span>${cipherGlyphs(prepared.handle)}</span></span>
            <span class="wax-seal" aria-hidden="true">?</span>
            <span class="unsigned-tag">unsigned</span>
          </div>
        </div>
      `;
    }
    const practiceMode = state.mode === 'practice';
    const action = practiceMode || state.account ? 'focus-bid' : 'connect';
    const label = practiceMode ? 'Write the practice bid' : state.account ? 'Write the seal below' : 'Take chair 04';
    return `
      <div class="seat-place seat-${index} is-open">
        <button class="chair-invitation" data-action="${action}" ${state.phase === 'no-wallet' ? 'disabled' : ''} aria-label="${label}">
          <span class="chair-back" aria-hidden="true"></span>
          <span class="chair-label">${label}</span>
        </button>
      </div>
    `;
  }

  const openedBid = data?.practice && state.reveal?.practice ? state.reveal.allBids[index] : null;
  return `
    <div class="seat-place seat-${index} ${seat.hasBid ? 'is-sealed' : 'is-pending'} ${seat.isUser ? 'is-user' : ''} ${seat.isWinner ? 'is-winner' : ''}">
      <div class="envelope-object ${crackEvidence(data, index) ? 'has-crack' : ''}" role="img" aria-label="${escapeHtml(seat.name)}: ${escapeHtml(seat.status)}${crackEvidence(data, index) ? ' — a hairline crack in the wax' : ''}">
        <span class="envelope-flap" aria-hidden="true"></span>
        <span class="cipher-strip" aria-hidden="true"><span>${cipherGlyphs(seat.cipher)}</span></span>
        <span class="wax-seal" aria-hidden="true">${seat.hasBid ? 'V' : '—'}</span>
        ${crackEvidence(data, index) ? '<span class="wax-crackline" aria-hidden="true"></span>' : ''}
        ${openedBid !== null && openedBid !== undefined ? `<span class="opened-bid">${escapeHtml(openedBid)}d</span>` : ''}
        ${seat.isWinner ? '<span class="winner-ribbon">winner</span>' : ''}
      </div>
      ${showCharacterIntro(data) && index < 3 ? `<span class="behavior-slip">${escapeHtml(seat.character.action)}</span>` : ''}
    </div>
  `;
}

function renderLedger(data) {
  const reveal = state.reveal;
  const settled = !!data?.lot?.settled;
  const winnerText = reveal ? reveal.winnerName : settled ? 'awaiting decryption' : '—';
  const priceText = reveal ? `${reveal.secondPrice} ducats` : settled ? 'awaiting decryption' : '—';
  const scrambleWinner = reveal && !reveal.presented;
  return `
    <aside class="evidence-ledger ${state.ledgerOpen ? 'is-open' : ''}" aria-label="Clerk evidence ledger">
      <div class="ledger-head">
        <div>
          <span>clerk's evidence</span>
          <strong>${data ? `Lot ${displayLotNumeral(data)}` : 'reading chain'}</strong>
        </div>
        <button class="ledger-close" data-action="toggle-ledger" aria-label="Close evidence">×</button>
      </div>

      ${renderLedgerLots()}

      <ol class="ledger-seats">
        ${[0, 1, 2, 3].map((index) => renderLedgerSeat(data, index)).join('')}
      </ol>

      ${(!data?.practice || state.reveal?.practice) ? `<div class="verdict-book" role="group" aria-label="Public verdict">
        <div class="verdict-line">
          <span>WINNER</span>
          <strong ${scrambleWinner ? `data-scramble data-final="${escapeHtml(winnerText)}"` : ''}>${scrambleWinner ? '········' : escapeHtml(winnerText)}</strong>
        </div>
        <div class="verdict-line">
          <span>SECOND PRICE</span>
          <strong ${scrambleWinner ? `data-scramble data-final="${escapeHtml(priceText)}"` : ''}>${scrambleWinner ? '········' : escapeHtml(priceText)}</strong>
        </div>
      </div>` : ''}

      ${renderPracticeExposure(data)}
      ${renderCipherEvidence(data)}
      ${renderLedgerLog()}
    </aside>
  `;
}


function renderPracticeExposure(data) {
  if (!data?.practice || !state.reveal?.practice) return '';
  const causal = buildCausalVerdict(state.reveal.allBids, data.result);
  const rows = state.reveal.allBids.map((bid, index) => {
    const name = index === 3 ? 'You' : CHARACTERS[index].name;
    return `<div><span>${escapeHtml(name)}</span><strong>${escapeHtml(bid)}d</strong></div>`;
  }).join('');
  return `
    <div class="practice-exposure">
      <span>the clerk opened every envelope</span>
      <div class="practice-bids">${rows}</div>
      ${causal ? `<p class="ledger-cause"><strong>Clerk's reading:</strong> ${escapeHtml(causal.lines.join(' '))} ${escapeHtml(causal.playerLine)}</p>` : ''}
      <p>At the Perfect Seal table, losing bids remain sealed; only winner and second price open.</p>
    </div>
  `;
}

function renderLedgerLots() {
  if (state.mode === 'practice') {
    const gossip = stairwellGossip(state.career);
    return `
      <p class="ledger-hint">Practice evidence is local only — seats, bids, and the clerk's reading. No chain, no signatures, no encryption.</p>
      <div class="stairwell-gossip" aria-label="Stairwell talk">
        <span class="card-kicker">heard in the stairwells · tonight</span>
        ${gossip.map((line) => `<p class="gossip-line">${escapeHtml(line)}</p>`).join('')}
      </div>
    `;
  }
  if (!state.account) {
    return `<p class="ledger-hint">Connect Sepolia to inspect live lots.</p>`;
  }
  const settledFacts = state.candidates
    .filter((c) => c.lot.settled)
    .slice(0, 3)
    .map((c) => `Lot ${lotNumeral(c.meta.lotId)} — settled onchain. The winner and price are public decryption; the losing numbers never opened.`)
    .map((fact) => `<p class="gossip-line">${escapeHtml(fact)}</p>`)
    .join('');
  if (!state.candidates.length) {
    return `<p class="ledger-hint">Reading lot commitments…</p>`;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const factsBlock = settledFacts ? `<div class="stairwell-gossip"><span class="card-kicker">facts the chain has opened</span>${settledFacts}</div>` : '';
  const visible = state.candidates.filter((candidate) =>
    candidate.meta.directed
    || candidate.userSeat >= 0
    || (!candidate.lot.settled && Number(candidate.lot.closeTime || 0) > nowSec));
  const shown = visible.length ? visible : state.candidates.slice(-5);
  return `
    <div class="ledger-lots" role="group" aria-label="Demo lots">
      ${shown.map((candidate) => {
        const selected = candidate.meta.lotId === state.lotData?.meta.lotId;
        const expired = Number(candidate.lot.closeTime || 0) <= nowSec && !candidate.lot.settled;
        const status = candidate.lot.settled ? 'settled' : expired ? 'closed' : candidate.openSeatAvailable || candidate.userSeat >= 0 ? 'open' : 'full';
        return `<button class="ledger-lot ${selected ? 'selected' : ''}" data-action="select-lot" data-lot-id="${candidate.meta.lotId}">
          <span>${lotNumeral(candidate.meta.lotId)}</span><em>${status}</em>
        </button>`;
      }).join('')}
    </div>
    ${factsBlock}
  `;
}

function renderLedgerSeat(data, index) {
  const seat = describeSeat(data, index);
  const prepared = index === 3 ? preparedForData(data) : null;
  const ledgerStatus = prepared ? 'unsigned' : seat.hasBid ? (data?.practice ? 'paper' : 'sealed') : seat.isOpen ? 'open' : 'waiting';
  return `
    <li class="ledger-seat ${seat.hasBid ? 'is-sealed' : ''} ${seat.isOpen ? 'is-open' : ''} ${seat.isUser ? 'is-user' : ''} ${seat.isWinner ? 'is-winner' : ''}">
      <span class="ledger-no">0${index + 1}</span>
      <span class="ledger-name">${escapeHtml(seat.name)}</span>
      <span class="ledger-state">${escapeHtml(ledgerStatus)}</span>
    </li>
  `;
}

function renderCipherEvidence(data) {
  if (!data || data.practice) return '';
  const rows = [0, 1, 2, 3].map((index) => {
    const seat = describeSeat(data, index);
    return `<div class="proof-row">
      <span>0${index + 1}</span>
      <code title="${escapeHtml(seat.cipher)}">${shortHex(seat.cipher, 12, 8)}</code>
      <em>${seat.hasBid ? (data.practice ? 'paper only' : 'cipher only') : 'absent'}</em>
    </div>`;
  }).join('');
  const preview = state.cipherPreview ? `
    <div class="proof-row fresh">
      <span>new</span>
      <code title="${escapeHtml(state.cipherPreview.handle)}">${shortHex(state.cipherPreview.handle, 12, 8)}</code>
      <em>${state.cipherPreview.proofBytes} byte proof</em>
    </div>` : '';
  return `
    <details class="ledger-disclosure">
      <summary>${data.practice ? 'paper evidence' : 'cipher evidence'} <small>${data.practice ? 'practice only · not encrypted' : 'handles are not plaintext bids'}</small></summary>
      <div class="proof-table">${rows}${preview}</div>
    </details>
  `;
}

function renderLedgerLog() {
  if (!state.actionLog.length) return '';
  return `
    <details class="ledger-disclosure">
      <summary>table log</summary>
      <div class="log-lines">${state.actionLog.map((line) => `<div>${escapeHtml(line)}</div>`).join('')}</div>
    </details>
  `;
}



function renderInterlude(data) {
  const accusation = state.accusation;
  const forged = !!state.forge;
  const rivalButtons = RIVALS.map((rival, index) => {
    const armed = accusation === rival.id;
    const crack = data?.deal?.rivals?.[rival.id]?.crackSeen;
    return `<button class="accuse-button ${armed ? 'is-armed' : ''} ${crack ? 'has-evidence' : ''}" data-action="accuse-rival" data-rival="${rival.id}">
      ${escapeHtml(CHARACTERS[index].name.replace('Count ', '').replace('Donna ', '').replace('Il ', ''))}${armed ? ' — accused' : ''}${crack && !armed ? ' · cracked wax' : ''}
    </button>`;
  }).join('');

  if (state.knifeOpen && !forged) {
    return `
      <div class="dock-main interlude knife-work">
        <div class="dock-copy">
          <span>the knife · forbidden</span>
          <strong>Choose an envelope. Rewrite what it holds.</strong>
          <em>Press and hold to work — release the instant an eye opens on you. Caught-handed: your bid is struck and the house fines you 14d and more. Unseen: their envelope opens to your number.</em>
        </div>
        <div class="knife-targets">
          ${RIVALS.map((rival, index) => `
            <button class="knife-target ${state.knifeTarget === rival.id ? 'is-chosen' : ''}" data-action="knife-target" data-rival="${rival.id}" ${state.practiceMemory[rival.id].timesCaught > 0 ? 'disabled title="A mask once caught seals twice — beyond the knife tonight"' : ''}>
              ${escapeHtml(CHARACTERS[index].name)}
            </button>`).join('')}
        </div>
        ${state.knifeTarget ? `
          <div class="knife-write">
            <label class="bid-blank small"><span class="sr-only">Replacement number</span><input id="knife-input" type="number" min="1" max="999" inputmode="numeric" placeholder="write what it should say" value="${escapeHtml(state.knifeBid || '')}" /></label>
            <span>d</span>
          </div>
          <div class="knife-hold-wrap">
            <button class="knife-hold" data-knife-hold ${state.knifeBidValid ? '' : 'disabled'}>HOLD — work the knife</button>
            <div class="knife-progress" aria-hidden="true"><i style="width: 0%"></i></div>
            <div class="knife-gaze" role="note" aria-label="The eyes of the room — lit means watching">
              <span class="gaze-label">the eyes</span>
              ${RIVALS.map((r) => `<span class="gaze-eye" data-eye="${r.id}"><i></i></span>`).join('')}
            </div>
          </div>
        ` : '<div class="knife-hint">the winner pays what the runner-up wrote — choose well</div>'}
        <button class="wax-button quiet" data-action="knife-close">Put the knife away</button>
      </div>
    `;
  }

  return `
    <div class="interlude-block">
      <div class="dock-main interlude">
        <div class="dock-copy">
          <span>the clerk steps away</span>
          <strong>Your paper envelope rests on the table.</strong>
          <em>${state.practiceSeries.round === 0 && !forged && !accusation ? 'Paper keeps no secrets well. Watch the room — then decide what you dare.' : 'The envelopes wait. So do the eyes.'}</em>
        </div>
        <div class="verb">
          <button class="wax-button" data-action="practice-close">Call the close</button>
          <small class="verb-stakes">ends the round — every envelope opens, every deed is weighed</small>
        </div>
        ${!forged ? `<div class="verb">
          <button class="wax-button secondary knife-open" data-action="knife-open">The knife</button>
          <small class="verb-stakes">rewrite one envelope — caught, your bid is struck and the house fines you</small>
        </div>` : '<span class="forged-note">the knife has done its work</span>'}
      </div>
      <div class="accuse-row" role="group" aria-label="Accuse a rival of tampering">
        <span class="accuse-label">name a cheat${accusation ? ' — the clerk will verify that one envelope at the close' : ''}:</span>
        ${rivalButtons}
        <small class="verb-stakes accuse-stakes">one naming only · proven right, his bid is void and the house pays you 10d · wrong, it costs you 8d — and he remembers</small>
      </div>
    </div>
  `;
}

function renderPracticeDock(data) {
  if (!data) {
    return {
      content: `
        <div class="dock-main">
          <div class="dock-copy"><span>practice table</span><strong>The practice table failed to open.</strong></div>
          <button class="wax-button secondary" data-action="start-practice">Practice free</button>
        </div>
      `,
      note: 'paper seals · no chain',
    };
  }

  const hasBid = practiceHasBid(data);
  const valuation = Number(data.meta.commission || commissionForLot(data.meta));
  const patron = data.meta.patron || patronForLot(data.meta);
  const round = Math.min(PRACTICE_EVENING_LENGTH, state.practiceSeries.round + 1);
  let content = '';
  let note = `round ${round}/${PRACTICE_EVENING_LENGTH} · paper seals · no chain · no signatures`;

  if (state.eveningClose) {
    content = renderEveningCloseCard();
    note = '';
  } else if (state.reveal?.practice) {
    content = renderPracticeVerdictCard(data, state.reveal);
    note = 'paper exposes every losing bid · perfect seal exposes only winner and second price';
  } else if (data.lot.settled) {
    content = `
      <div class="dock-main">
        <div class="dock-copy"><span>practice closed</span><strong>The clerk can open every envelope.</strong></div>
        <button class="wax-button" data-action="practice-open">Open the paper envelopes</button>
      </div>
    `;
    note = 'paper verification exposes every losing bid';
  } else if (hasBid) {
    content = renderInterlude(data);
    note = 'the clerk steps away · what happens before the close is yours';
  } else {
    const pips = Array.from({ length: PRACTICE_EVENING_LENGTH }, (_, i) =>
      `<i class="pip ${i < round ? 'is-lit' : ''}" aria-hidden="true"></i>`).join('');
    content = `
      <div class="commission-inline" role="note" aria-label="Private commission, round ${round} of ${PRACTICE_EVENING_LENGTH}">
        <span class="commission-meta"><span class="round-pips" title="evening progress — lot ${round} of ${PRACTICE_EVENING_LENGTH}">${pips}</span> your commission</span>
        <strong>${escapeHtml(patron.name)} will pay ${valuation}d for this lot.</strong>
      </div>
      ${firstSealGuidance() ? `<div class="coach-mark" role="note">
        <strong>Write what the fan is truly worth to you.</strong>
        <span>The winner pays the <em>second</em> price — so honesty is the winning move. Nobody at this table sees your number.</span>
      </div>` : ''}
      <div class="dock-main committal">
        <div class="commit-sentence" role="group" aria-label="Practice bid commitment sentence">
          <span>Your secret bid</span>
          <label class="bid-blank ${firstSealGuidance() ? 'is-coached' : ''}">
            <span class="sr-only">Practice bid in whole ducats</span>
            <input id="bid-input" data-bid-input type="number" min="1" max="999" inputmode="numeric" placeholder="···" value="${escapeHtml(state.draftBid)}" />
          </label>
          <span>d</span>
        </div>
        <button class="wax-button" data-action="practice-seal">Seal paper bid</button>
        <button class="wax-button quiet" data-action="leave-practice">Leave practice</button>
      </div>
      ${state.practiceCompletions === 0 && round === 1 && !hasBid ? '<div class="paper-warning">Paper practice: the clerk can open every envelope. Perfect Seal cannot.</div>' : ''}
      ${state.error ? `<div class="dock-error">${escapeHtml(state.error)}</div>` : ''}
    `;
    note = `tonight's table · same lots, same room, everywhere`;
  }

  return { content, note };
}


function renderEpilogue(entries) {
  // what the paper never proved: substitutions nobody verified stand as fact —
  // and only now, over the tally, does the clerk say what the room never checked.
  const cheats = [];
  entries.forEach((entry, index) => {
    (entry.unverifiedCheats || []).forEach((cheat) => cheats.push({ ...cheat, round: index + 1, title: entry.title }));
  });
  if (!cheats.length) {
    return `<div class="evening-epilogue"><span class="card-kicker">what the paper never proved</span>
      <p class="epilogue-line">Nothing hidden this evening — or nothing you failed to see. Paper keeps no secrets well; the seal keeps them perfectly.</p></div>`;
  }
  const lines = cheats.map((cheat) => {
    if (cheat.player) {
      const targetName = CHARACTERS[RIVALS.findIndex((r) => r.id === cheat.target)]?.name || cheat.target;
      return `<p class="epilogue-line is-sharp">Lot ${['I','II','III'][cheat.round - 1] || cheat.round}: your knife rewrote ${escapeHtml(targetName)}'s envelope to ${cheat.written}d. Nobody verified it. The paper never knew.</p>`;
    }
    const name = CHARACTERS[RIVALS.findIndex((r) => r.id === cheat.id)]?.name || cheat.id;
    const outcome = cheat.won ? ' It won him the lot.' : '';
    return `<p class="epilogue-line is-bad">Lot ${['I','II','III'][cheat.round - 1] || cheat.round}: ${escapeHtml(name)} wrote ${cheat.written}d — but the envelope opened at ${cheat.stood}d. Nobody verified it, so the substitution stands.${outcome}</p>`;
  });
  return `<div class="evening-epilogue"><span class="card-kicker">what the paper never proved</span>${lines.join('')}
    <p class="epilogue-line">At the Perfect Seal table none of this exists. The seal is the proof.</p></div>`;
}

function renderEveningCloseCard() {
  const series = state.practiceSeries;
  if (!state.eveningRecorded) {
    state.career = recordPracticeEvening(state.career, series);
    saveCareer(state.career);
    state.eveningRecorded = true;
  }
  const purse = series.purse;
  const entries = series.history;
  const career = state.career;
  const tier = reputationTier(career);
  const tone = purse > 0 ? 'good' : purse < 0 ? 'bad' : 'neutral';
  const patronLine = purse > 0
    ? 'The patrons are pleased. Your commissions are renewed for another evening.'
    : purse < 0
      ? 'The evening cost you. In the stairwells, the patrons already speak of other agents.'
      : 'You kept your purse intact — and empty. The patrons yawn and look elsewhere.';
  const positive = entries.filter((entry) => entry.delta > 0).sort((a, b) => b.delta - a.delta)[0];
  const negative = entries.filter((entry) => entry.delta < 0).sort((a, b) => a.delta - b.delta)[0];
  const wonCount = entries.filter((entry) => entry.winnerIndex === 3).length;
  const bestLine = positive
    ? `Your finest hour: ${positive.title} — ${formatSignedDucats(positive.delta)}.`
    : wonCount === 0
      ? 'You never outwrote the room — sitting out costs nothing, and earns nothing.'
      : 'You won without profit. Discipline, of a sort.';
  const worstLine = negative
    ? `The costly lesson: ${negative.title} — ${formatSignedDucats(negative.delta)}.`
    : '';
  const hasWallet = !!window.ethereum;
  const sealCta = hasWallet
    ? '<button class="wax-button" data-action="evening-go-onchain">Play the Perfect Seal <small class="cta-badge">needs a Sepolia wallet</small></button>'
    : '<button class="wax-button quiet cta-stub" disabled title="This browser has no wallet">Play the Perfect Seal <small class="cta-badge">needs a Sepolia wallet</small></button>';
  const againClass = hasWallet ? 'wax-button secondary' : 'wax-button';

  return `
    <section class="verdict-document evening-close ${tone}" aria-label="Evening close">
      <div class="verdict-document-head">
        <span>evening close · ${entries.length}/${PRACTICE_EVENING_LENGTH} commissions</span>
        <strong>${purse > 0 ? 'A PROFITABLE EVENING' : purse < 0 ? 'THE EVENING COST YOU' : 'AN EMPTY-PURSED EVENING'}</strong>
      </div>
      <div class="verdict-body-grid">
        <div class="verdict-hero is-result">
          <span>evening purse</span>
          <strong>${formatSignedDucats(purse)}</strong>
          <em>${wonCount} of ${entries.length} lots won</em>
        </div>
        <div class="verdict-facts evening-lots">
          ${entries.map((entry, index) => `<div><span>${escapeHtml(entry.title || `lot ${index + 1}`)}</span><strong>${entry.winnerIndex === 3 ? formatSignedDucats(entry.delta) : 'lost'}</strong></div>`).join('')}
        </div>
      </div>
      <p class="verdict-summary">${escapeHtml(bestLine)}${worstLine ? ` ${escapeHtml(worstLine)}` : ''}</p>
      <p class="verdict-summary patron-verdict">${escapeHtml(patronLine)}</p>
      ${renderEpilogue(entries)}
      <p class="evening-teach">At the Perfect Seal table, the losing envelopes never open — your mistakes stay yours. Paper practice exposes everything.</p>
      <div class="career-book" aria-label="The patron's book">
        <span class="card-kicker">the patron's book</span>
        <div class="career-grid">
          <div><span>career purse</span><strong>${formatSignedDucats(career.purse)}</strong></div>
          <div><span>evenings</span><strong>${career.evenings}</strong></div>
          <div><span>standing</span><strong>${escapeHtml(tier.title)}</strong></div>
          ${career.bestStreak > 1 ? `<div><span>best streak</span><strong>${career.bestStreak} evenings</strong></div>` : ''}
        </div>
        <p class="career-line">${escapeHtml(tier.line)}</p>
        ${career.name == null ? `
          <div class="name-signing">
            <label for="agent-name">Sign the book — the patrons insist on a name:</label>
            <div class="name-row">
              <input id="agent-name" data-name-input type="text" maxlength="24" placeholder="a name for the stairwells" />
              <button class="wax-button secondary" data-action="sign-name">Sign</button>
            </div>
          </div>` : `<p class="career-signed">signed — <strong>${escapeHtml(career.name)}</strong></p>`}
      </div>
      <div class="verdict-actions">
        <button class="wax-button secondary" data-action="copy-testimony">${state.testimonyCopied ? 'Copied — paste it anywhere' : 'Copy the evening’s testimony'}</button>
        ${sealCta}
        <button class="${againClass}" data-action="start-practice">Play another evening</button>
      </div>
    </section>
  `;
}

// ?clean — measuring mode for user tests: suppresses the answer-key coaching
// so comprehension questions measure the game, not the hint. The rule placard
// and welcome facts stay (they state rules, not strategy); the coach-mark's
// "honesty is the winning move" is the key that contaminates.
const CLEAN_MODE = (() => {
  try { return new URLSearchParams(window.location.search).has('clean'); } catch { return false; }
})();

function firstSealGuidance() {
  if (CLEAN_MODE) return false;
  try {
    return !localStorage.getItem('vickrey-has-sealed');
  } catch {
    return false;
  }
}

function markSealed() {
  try { localStorage.setItem('vickrey-has-sealed', '1'); } catch { /* private mode */ }
}

function renderDock(data) {
  if (state.mode === 'practice') {
    const practice = renderPracticeDock(data);
    return `
      <footer class="action-dock is-practice" aria-live="polite">
        <div class="dock-inner">
          ${practice.content}
          ${practice.content.includes('verdict-document') ? '' : `<div class="dock-note">${escapeHtml(practice.note)}</div>`}
        </div>
      </footer>
    `;
  }

  const evaluation = data && state.account && !data.preview ? evaluateLot(data, state.account) : null;
  let content = '';
  let note = 'ciphertext in · two facts out';

  if (state.phase === 'no-wallet') {
    content = `
      <div class="dock-main entry-actions">
        <div class="dock-copy"><span>sealed-bid auction</span><strong>Take a chair and write one sealed number.</strong><em>${escapeHtml(clerkWelcome(state.career) || 'Practice free first; onchain play encrypts losing bids.')}</em></div>
        <button class="wax-button" data-action="start-practice">Practice free</button>
      </div>
    `;
    note = 'practice needs no wallet';
  } else if (!state.account) {
    content = `
      <div class="dock-main entry-actions">
        <div class="dock-copy"><span>sealed-bid auction</span><strong>Take a chair and write one sealed number.</strong><em>${escapeHtml(clerkWelcome(state.career) || 'Practice free, or take the empty chair on Sepolia.')}</em></div>
        <button class="wax-button secondary" data-action="start-practice" ${isBusy() ? 'disabled' : ''}>Practice free</button>
        <button class="wax-button" data-action="connect" ${isBusy() ? 'disabled' : ''}>
          ${state.phase === 'connecting' ? 'Opening…' : 'Play onchain'}
        </button>
      </div>
      ${state.error ? `<div class="dock-error">${escapeHtml(state.error)}</div>` : ''}
    `;
    note = 'connecting is not a signature · bids encrypt before submission';
  } else if (!data) {
    content = `
      <div class="dock-main">
        <div class="dock-copy"><span>clerk reading</span><strong>The table is being inspected.</strong></div>
        <button class="wax-button secondary" data-action="refresh" ${isBusy() ? 'disabled' : ''}>Inspect again</button>
      </div>
      ${state.error ? `<div class="dock-error">${escapeHtml(state.error)}</div>` : ''}
    `;
  } else if (data.lot.settled) {
    const reveal = state.reveal;
    content = reveal ? renderPerfectVerdictCard(data, reveal, evaluation) : `
      <div class="dock-main">
        <div class="dock-copy"><span>settlement sealed</span><strong>Two facts may open.</strong></div>
        <button class="wax-button" data-action="decrypt-results" ${isBusy() ? 'disabled' : ''}>
          ${state.phase === 'decrypting' ? 'Decrypting…' : 'Reveal verdict'}
        </button>
      </div>
    `;
    note = evaluation?.userHasBid
      ? 'winner and second price only · verify is optional: EIP-712 signature, no gas'
      : 'winner and second price only · losing bids stay sealed';
  } else if (preparedForData(data)) {
    const prepared = preparedForData(data);
    content = `
      <div class="dock-main prepared-review">
        <div class="dock-copy"><span>encrypted bid ready</span><strong>${escapeHtml(prepared.amount)}d is inside the cipher; the table cannot read it.</strong></div>
        <button class="wax-button" data-action="submit-prepared" ${isBusy() ? 'disabled' : ''}>
          ${state.phase === 'submitting' ? 'Submitting…' : 'Submit encrypted bid'}
        </button>
        <button class="wax-button quiet" data-action="discard-prepared" ${isBusy() ? 'disabled' : ''}>Tear it up</button>
      </div>
      <div class="signing-receipt" role="group" aria-label="What this transaction does">
        <div><span>cipher holds</span><strong>your number</strong></div>
        <div><span>table sees</span><strong>handle + ${prepared.proofBytes} byte proof</strong></div>
        <div><span>never sees</span><strong>plaintext bid · no ducats move</strong></div>
        <div><span>submitting</span><strong>tx gas · irreversible seal</strong></div>
      </div>
      ${state.error ? `<div class="dock-error">${escapeHtml(state.error)}</div>` : ''}
    `;
    note = 'encryption already happened locally · submitting presses the seal on Sepolia';
  } else if (evaluation?.canBid) {
    content = `
      <div class="commission-inline" role="note" aria-label="Private commission">
        <span>commission</span>
        <strong>${escapeHtml(patronForLot(data.meta).name)} will pay ${commissionForLot(data.meta)}d for this lot.</strong>
      </div>
      <div class="dock-main committal">
        <div class="commit-sentence" role="group" aria-label="Bid commitment sentence">
          <span>Your secret bid</span>
          <label class="bid-blank">
            <span class="sr-only">Sealed bid in whole ducats</span>
            <input id="bid-input" data-bid-input type="number" min="1" max="999" inputmode="numeric" placeholder="···" value="${escapeHtml(state.draftBid)}" ${isBusy() ? 'disabled' : ''} />
          </label>
          <span>d</span>
        </div>
        <button class="wax-button" data-action="seal-bid" ${isBusy() ? 'disabled' : ''}>
          ${state.phase === 'encrypting' ? 'Encrypting…' : 'Prepare encrypted bid'}
        </button>
      </div>
      ${state.error ? `<div class="dock-error">${escapeHtml(state.error)}</div>` : ''}
    `;
    note = `appraisal ${data.meta.estimate}d · first step encrypts locally · no wallet prompt yet`;
  } else if (evaluation?.userHasBid) {
    content = `
      <div class="dock-main">
        <div class="dock-copy"><span>sealed · close is a Sepolia transaction</span><strong>Your cipher rests on the table.</strong></div>
        <button class="wax-button" data-action="settle" ${!evaluation.canSettle || isBusy() ? 'disabled' : ''}>
          ${state.phase === 'settling' ? 'Computing…' : 'Close the lot'}
        </button>
        <button class="wax-button secondary" data-action="decrypt-own" ${isBusy() ? 'disabled' : ''}>
          ${state.phase === 'decrypting-own' ? 'Signing…' : 'Verify my bid'}
        </button>
      </div>
      ${state.ownBid !== null ? `<div class="dock-proof">your ACL plaintext: <strong>${escapeHtml(state.ownBid)}d</strong></div>` : ''}
      ${state.error ? `<div class="dock-error">${escapeHtml(state.error)}</div>` : ''}
    `;
    note = `${toNumber(data.lot.bidCount)}/4 ciphertexts · close costs gas · verify is optional, read-only, no gas`;
  } else {
    content = `
      <div class="dock-main">
        <div class="dock-copy"><span>spectator · close is a Sepolia transaction</span><strong>${evaluation?.openSeatAvailable ? 'Choose an open lot.' : 'This table is full.'}</strong></div>
        <button class="wax-button" data-action="settle" ${!evaluation?.canSettle || isBusy() ? 'disabled' : ''}>Close the lot</button>
        <button class="wax-button secondary" data-action="refresh" ${isBusy() ? 'disabled' : ''}>Inspect again</button>
      </div>
      ${state.error ? `<div class="dock-error">${escapeHtml(state.error)}</div>` : ''}
    `;
  }

  return `
    <footer class="action-dock" aria-live="polite">
      <div class="dock-inner">
        ${content}
        ${content.includes('verdict-document') ? '' : `<div class="dock-note">${escapeHtml(note)}</div>`}
      </div>
    </footer>
  `;
}

function animateScrambles() {
  document.querySelectorAll('[data-scramble]').forEach((el) => {
    if (state.reveal) state.reveal.presented = true;
    const finalText = el.dataset.final || el.textContent;
    const glyphs = 'ΞΨΩΦΔΛΣ∴◆◇╳⌁⊹×+';
    let frame = 0;
    const total = 18;
    const timer = setInterval(() => {
      frame += 1;
      if (!el.isConnected || frame >= total) {
        clearInterval(timer);
        if (el.isConnected) {
          el.textContent = finalText;
          el.classList.remove('is-decrypting');
        }
        return;
      }
      const solved = Math.floor((frame / total) * finalText.length);
      el.classList.add('is-decrypting');
      el.textContent = finalText.split('').map((char, index) => {
        if (char === ' ' || index < solved) return char;
        return glyphs[(Math.random() * glyphs.length) | 0];
      }).join('');
    }, 46);
  });
}

function evaluateLot(data, account) {
  const now = Math.floor(Date.now() / 1000);
  const seats = data.seats || [];
  const ciphers = data.ciphers || [];
  const userSeat = account ? seats.findIndex((seat) => seat.toLowerCase() === account.toLowerCase()) : -1;
  const openSeatIndex = data.meta.openSeatIndex ?? 3;
  const openSeatAvailable = seats[openSeatIndex] === ZeroAddress;
  const userCipher = userSeat >= 0 ? ciphers[userSeat] : ZERO_HASH;
  const userHasBid = userSeat >= 0 && userCipher !== ZERO_HASH;
  const bidCount = toNumber(data.lot.bidCount);
  const biddingOpen = now < toNumber(data.lot.closeTime);

  return {
    userSeat,
    openSeatAvailable,
    userHasBid,
    canBid: !data.lot.settled && biddingOpen && !userHasBid && (userSeat >= 0 || openSeatAvailable),
    canSettle: !data.lot.settled && bidCount > 0 && (bidCount === 4 || !biddingOpen),
  };
}

async function ensureSepolia() {
  const chainId = await window.ethereum.request({ method: 'eth_chainId' });
  if (chainId === SEPOLIA_CHAIN_ID) return;
  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: SEPOLIA_CHAIN_ID }],
    });
  } catch (error) {
    if (error.code !== 4902) throw error;
    await window.ethereum.request({
      method: 'wallet_addEthereumChain',
      params: [{
        chainId: SEPOLIA_CHAIN_ID,
        chainName: 'Ethereum Sepolia',
        nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
        rpcUrls: ['https://ethereum-sepolia-rpc.publicnode.com'],
        blockExplorerUrls: [EXPLORER],
      }],
    });
  }
}

async function connectWallet() {
  if (!window.ethereum || isBusy()) return;
  if (state.mode === 'practice') {
    state.mode = 'sepolia';
    state.practice = null;
    clearLotArtifacts();
  }
  state.phase = 'connecting';
  state.error = null;
  render();
  try {
    await ensureSepolia();
    const provider = new BrowserProvider(window.ethereum);
    await provider.send('eth_requestAccounts', []);
    state.provider = provider;
    state.signer = await provider.getSigner();
    state.account = await state.signer.getAddress();
    state.contract = new Contract(CONTRACT_ADDRESS, ABI, state.signer);
    addLog(`wallet seated ${shortAddress(state.account)}`);
    unlockAudio();
    startAmbient();
    greetReturningPlayer();
    await refreshLots();
  } catch (error) {
    state.phase = 'disconnected';
    state.error = friendlyError(error);
    render();
  }
}

async function readLot(meta) {
  const [lot, seatsRaw] = await Promise.all([
    state.contract.getLot(meta.lotId),
    state.contract.seatsOf(meta.lotId),
  ]);
  const seats = Array.from(seatsRaw).map((seat) => seat.toLowerCase() === ZeroAddress.toLowerCase() ? ZeroAddress : seat);
  const ciphers = await Promise.all([0, 1, 2, 3].map((seat) => state.contract.bidCipher(meta.lotId, seat)));
  const evaluation = evaluateLot({ meta, lot, seats, ciphers }, state.account);
  return { meta, lot, seats, ciphers, ...evaluation };
}

async function refreshLots(preferredLotId = state.selectedLotId) {
  if (!state.contract) return;
  state.phase = 'loading';
  state.error = null;
  render();
  try {
    const candidates = await Promise.all(deployment.demo.lots.map((meta) => readLot(meta)));
    state.candidates = candidates;

    const preferred = preferredLotId != null ? candidates.find((candidate) => candidate.meta.lotId === Number(preferredLotId)) : null;
    const resumable = candidates.find((candidate) => candidate.userSeat >= 0 && !candidate.lot.settled);
    const featuredId = featuredChainLotId(candidates.filter((c) => c.meta.directed && !c.lot.settled && c.canBid).map((c) => c.meta.lotId));
    const featured = featuredId != null ? candidates.find((candidate) => candidate.meta.lotId === featuredId) : null;
    const joinable = candidates.find((candidate) => !candidate.lot.settled && candidate.canBid);
    const settled = candidates.find((candidate) => candidate.lot.settled);
    const selected = preferred || resumable || featured || joinable || settled || candidates[0];

    const nextLotId = selected?.meta.lotId ?? null;
    if (nextLotId !== state.selectedLotId) clearLotArtifacts();
    state.lotData = selected;
    state.selectedLotId = nextLotId;
    state.phase = 'ready';
    addLog(`lot ${state.selectedLotId} inspected · ${toNumber(selected.lot.bidCount)}/4 ciphertexts`);
    render();
  } catch (error) {
    state.phase = 'ready';
    state.error = friendlyError(error);
    render();
  }
}

async function ensureFhevm() {
  if (state.fhevm) return state.fhevm;
  const sdk = await import('@zama-fhe/relayer-sdk/web');
  await sdk.initSDK();
  state.fhevm = await sdk.createInstance({ ...sdk.SepoliaConfig, network: window.ethereum });
  return state.fhevm;
}

async function sealBid() {
  const data = state.lotData;
  if (!data || isBusy() || preparedForData(data)) return;
  const amount = Number(state.draftBid || document.querySelector('[data-bid-input]')?.value);
  if (!Number.isInteger(amount)) {
    state.error = 'Whole ducats only — the clerk writes no fractions.';
    render();
    return;
  }
  if (amount < 1 || amount > 999) {
    state.error = 'Choose a bid between 1 and 999 ducats.';
    render();
    return;
  }

  state.error = null;
  state.ownBid = null;
  state.cipherPreview = null;
  state.preparedBid = null;
  try {
    state.phase = 'encrypting';
    addLog(`encrypting ${amount}d locally — plaintext is not calldata`);
    render();

    const ritual = startCipherRitual(amount);
    const fhevm = await ensureFhevm();
    const input = fhevm.createEncryptedInput(CONTRACT_ADDRESS, state.account);
    input.add32(amount);
    const encrypted = await input.encrypt();
    await ritual.finish();
    const handle = hexlify(encrypted.handles[0]);
    const inputProof = hexlify(encrypted.inputProof);
    const proofBytes = Math.max(0, (inputProof.length - 2) / 2);
    state.cipherPreview = { handle, proofBytes };
    state.preparedBid = {
      amount,
      lotId: data.meta.lotId,
      handle,
      inputProof,
      proofBytes,
    };
    state.phase = 'ready';
    addLog(`cipher prepared ${shortHex(handle, 14, 10)} · proof ${proofBytes} bytes · not signed`);
    render();
  } catch (error) {
    state.phase = 'ready';
    state.error = friendlyError(error);
    render();
  }
}

async function submitPreparedBid() {
  const prepared = state.preparedBid;
  const data = state.lotData;
  if (!prepared || !data || prepared.lotId !== data.meta.lotId || isBusy()) return;
  state.error = null;
  const ritual = startWaxRitual();
  try {
    state.phase = 'submitting';
    render();
    const tx = await state.contract.submitBid(prepared.lotId, prepared.handle, prepared.inputProof);
    ritual.signed();
    addLog(`seal transaction ${shortHex(tx.hash, 12, 8)}`);
    render();
    await tx.wait();
    addLog('seal confirmed · ACL granted only to this wallet and contract');
    state.preparedBid = null;
    await ritual.confirmed();
    await refreshLots(prepared.lotId);
  } catch (error) {
    ritual.abort();
    state.phase = 'ready';
    state.error = friendlyError(error);
    render();
  }
}

function discardPreparedBid() {
  if (!state.preparedBid || isBusy()) return;
  state.preparedBid = null;
  state.cipherPreview = null;
  state.error = null;
  addLog('prepared cipher torn up before signing');
  render();
}

async function settleLot() {
  const data = state.lotData;
  if (!data || isBusy()) return;
  state.error = null;
  try {
    state.phase = 'settling';
    addLog('settling encrypted top-two under FHE');
    render();
    const tx = await state.contract.closeAndReveal(data.meta.lotId);
    addLog(`settlement transaction ${shortHex(tx.hash, 12, 8)}`);
    await tx.wait();
    addLog('winner index and second price marked publicly decryptable');
    await refreshLots(data.meta.lotId);
  } catch (error) {
    state.phase = 'ready';
    state.error = friendlyError(error);
    render();
  }
}

async function decryptResults() {
  const data = state.lotData;
  if (!data || !data.lot.settled || isBusy()) return;
  state.error = null;
  try {
    state.phase = 'decrypting';
    render();
    const fhevm = await ensureFhevm();
    const [winnerHandle, secondPriceHandle] = await Promise.all([
      state.contract.winnerIndexCipher(data.meta.lotId),
      state.contract.secondPriceCipher(data.meta.lotId),
    ]);
    addLog(`public decrypt request · ${shortHex(winnerHandle, 12, 8)} + ${shortHex(secondPriceHandle, 12, 8)}`);
    const result = await fhevm.publicDecrypt([winnerHandle, secondPriceHandle]);
    const winnerIndex = Number(clearValuesFor(result, winnerHandle));
    const secondPrice = BigInt(clearValuesFor(result, secondPriceHandle)).toString();
    state.reveal = {
      winnerIndex,
      winnerName: winnerIndex === 3 || data.seats[winnerIndex]?.toLowerCase() === state.account.toLowerCase() ? 'You' : CHARACTERS[winnerIndex].name,
      secondPrice,
      presented: false,
    };
    state.phase = 'ready';
    addLog(`verdict revealed · seat ${winnerIndex + 1} pays ${secondPrice}d`);
    render();
    await playPerfectOpeningInteractive({
      seats: [0, 1, 2, 3].map((seat) => ({ name: data.seats[seat]?.toLowerCase() === state.account?.toLowerCase() ? 'You' : CHARACTERS[seat]?.name || `Seat ${seat + 1}` })),
      winnerIndex,
      secondPrice,
    });
    const reaction = perfectSealReaction(state.reveal);
    if (reaction) speakReactionsOnce(`chain-${data.meta.lotId}-${winnerIndex}`, [reaction]);
  } catch (error) {
    state.phase = 'ready';
    state.error = friendlyError(error);
    render();
  }
}

async function decryptOwnBid() {
  const data = state.lotData;
  if (!data || !state.account || isBusy()) return;
  const evaluation = evaluateLot(data, state.account);
  if (!evaluation.userHasBid) return;

  state.error = null;
  try {
    state.phase = 'decrypting-own';
    render();
    const fhevm = await ensureFhevm();
    const handle = data.ciphers[evaluation.userSeat];
    const keypair = fhevm.generateKeypair();
    const startTimestamp = Math.floor(Date.now() / 1000);
    const durationDays = 10;
    const contractAddresses = [CONTRACT_ADDRESS];
    const eip712 = fhevm.createEIP712(keypair.publicKey, contractAddresses, startTimestamp, durationDays);
    const signature = await state.signer.signTypedData(
      eip712.domain,
      { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
      eip712.message
    );
    const result = await fhevm.userDecrypt(
      [{ handle, contractAddress: CONTRACT_ADDRESS }],
      keypair.privateKey,
      keypair.publicKey,
      signature.replace(/^0x/, ''),
      contractAddresses,
      state.account,
      startTimestamp,
      durationDays
    );
    state.ownBid = BigInt(result[handle] ?? result[handle.toLowerCase()]).toString();
    state.phase = 'ready';
    addLog('own bid user-decrypted through the ACL');
    render();
  } catch (error) {
    console.error('own-envelope decryption failed', error, error?.cause);
    state.phase = 'ready';
    state.error = friendlyError(error);
    render();
  }
}



/* ---- the knife: press-and-hold forgery against the room's attention ----
   Progress accrues only while holding. Each rival's gaze sweeps on a staggered
   rhythm; holding while any eye is hot accrues exposure, and full exposure is
   a red-handed catch. Releasing in time keeps the work clean. */

const knifeLoop = { raf: null, holding: false, progress: 0, exposure: 0, phases: {}, start: 0 };

function knifeTargetId() {
  return state.knifeTarget;
}

function gazeHot(id, t) {
  // desynced sine sweeps — hot near the peak, staggered thirds like the paper original
  const idx = RIVALS.findIndex((r) => r.id === id);
  const phase = (t / 2600) * Math.PI * 2 + idx * (Math.PI * 2 / 3) + 0.4;
  return Math.abs(Math.sin(phase)) < 0.24;
}

function knifeTick(now) {
  const wrap = document.querySelector('.knife-hold-wrap');
  if (!wrap || !state.knifeOpen || state.forge) { stopKnifeLoop(); return; }
  if (!knifeLoop.start) knifeLoop.start = now;
  const t = now - knifeLoop.start;
  const dt = Math.min(0.05, (now - (knifeLoop.last || now)) / 1000);
  knifeLoop.last = now;

  const eyes = {};
  let anyHot = false;
  for (const r of RIVALS) {
    eyes[r.id] = gazeHot(r.id, t);
    if (eyes[r.id]) anyHot = true;
    const el = document.querySelector(`[data-eye="${r.id}"]`);
    if (el) el.classList.toggle('is-hot', eyes[r.id]);
    // the masks themselves carry the gaze — the room watches in turns
    const mask = document.querySelector(`.opponent-${RIVALS.indexOf(r)}`);
    if (mask) mask.classList.toggle('is-gazing', eyes[r.id]);
  }

  if (knifeLoop.holding) {
    knifeLoop.progress += dt / 3.0;   // ~3s of clean work to finish
    if (anyHot) knifeLoop.exposure += dt / 0.85;  // watched work betrays you fast
  } else {
    knifeLoop.exposure = Math.max(0, knifeLoop.exposure - dt * 0.4);
  }
  knifeLoop.exposure = Math.min(1, knifeLoop.exposure);
  knifeLoop.progress = Math.min(1, knifeLoop.progress);

  const bar = document.querySelector('.knife-progress i');
  if (bar) {
    bar.style.width = `${Math.round(knifeLoop.progress * 100)}%`;
    bar.classList.toggle('is-exposed', knifeLoop.exposure > 0.45);
  }
  const holdBtn = document.querySelector('[data-knife-hold]');
  if (holdBtn) holdBtn.classList.toggle('is-burning', knifeLoop.holding && anyHot);

  if (knifeLoop.exposure >= 1) {
    finishKnife(true);
    return;
  }
  if (knifeLoop.progress >= 1) {
    finishKnife(false);
    return;
  }
  knifeLoop.raf = requestAnimationFrame(knifeTick);
}

function startKnifeLoop() {
  if (knifeLoop.raf) return;
  knifeLoop.last = 0;
  knifeLoop.raf = requestAnimationFrame(knifeTick);
}

function stopKnifeLoop() {
  if (knifeLoop.raf) cancelAnimationFrame(knifeLoop.raf);
  knifeLoop.raf = null;
  knifeLoop.holding = false;
  knifeLoop.progress = 0;
  knifeLoop.exposure = 0;
  knifeLoop.start = 0;
  knifeLoop.last = 0;
}

function finishKnife(caught) {
  const target = knifeTargetId();
  const written = Number(state.knifeBid);
  stopKnifeLoop();
  state.knifeOpen = false;
  if (!target || !Number.isInteger(written) || written < 1 || written > 999) { render(); return; }
  state.forge = { target, writtenBid: written, caughtRedHanded: caught };
  if (caught) {
    addLog(`the room saw the knife — you are named at the box`);
    playSfx('wax-crack', { volume: 1.4 });
  } else {
    addLog(`the knife work is done — the envelope reads what you wrote`);
    playSfx('paper-fold', { volume: 0.6 });
  }
  render();
}

function startPractice() {
  if (isBusy()) return;
  clearLotArtifacts();
  state.mode = 'practice';
  state.practiceSeries = { round: 0, purse: 0, history: [] };
  state.eveningRecorded = false;
  state.eveningClose = false;
  state.practiceMemory = makeMemory();
  state.practice = makePracticeTable(0);
  state.phase = 'practice';
  state.error = null;
  addLog('practice evening opened locally — three commissions, paper seals, no chain');
  unlockAudio();
  startAmbient();
  greetReturningPlayer();
  render();
}

function nextPracticeLot() {
  if (state.mode !== 'practice' || !state.practice?.lot?.settled) return;
  clearLotArtifacts();
  const nextRound = Math.min(PRACTICE_EVENING_LENGTH - 1, state.practiceSeries.round + 1);
  state.practiceSeries.round = nextRound;
  state.practice = makePracticeTable(nextRound);
  state.phase = 'practice';
  state.error = null;
  addLog(`practice commission ${nextRound + 1} opened locally`);
  render();
}

function leavePractice() {
  if (state.mode !== 'practice') return;
  clearLotArtifacts();
  state.mode = 'sepolia';
  state.practice = null;
  state.phase = window.ethereum ? 'disconnected' : 'no-wallet';
  render();
  if (state.contract) refreshLots();
}

async function sealPracticeBid() {
  const data = state.practice;
  if (state.mode !== 'practice' || !data || data.lot.settled || practiceHasBid(data)) return;
  const amount = Number(state.draftBid || document.querySelector('[data-bid-input]')?.value);
  if (!Number.isInteger(amount)) {
    state.error = 'Whole ducats only — the clerk writes no fractions.';
    render();
    return;
  }
  if (amount < 1 || amount > 999) {
    state.error = 'Choose a bid between 1 and 999 ducats.';
    render();
    return;
  }

  markSealed();
  await playPaperSealRitual(amount);
  state.error = null;
  state.draftBid = String(amount);
  data.seats[3] = PRACTICE_ACCOUNT;
  data.ciphers[3] = makePaperCipher();
  data.bids[3] = amount;
  data.playerBid = amount;
  data.lot.bidCount = 4;
  addLog('practice paper seal closed locally — not encrypted, not signed');
  render();
}

function closePracticeLot() {
  const data = state.practice;
  if (state.mode !== 'practice' || !data || data.lot.settled || !practiceHasBid(data)) return;
  stopKnifeLoop();
  const resolution = resolveRound({
    deal: data.deal,
    playerBid: data.bids[3],
    playerForge: state.forge,
    accusation: state.accusation,
    memory: state.practiceMemory,
    rng: Math.random,
  });
  data.result = { winnerIndex: resolution.winnerIndex, secondPrice: resolution.secondPrice, resolution };
  data.bids = [...resolution.allBidsInSeatOrder];
  data.lot.settled = true;
  const caught = resolution.events.find((e) => e.type === 'player-caught');
  const exposed = resolution.events.find((e) => e.type === 'opponent-caught');
  if (caught) addLog(`caught at the box — the clerk strikes your bid and fines you ${caught.fine}d`);
  if (exposed) addLog(`the wax proves the swap — ${exposed.id} is fined and voided`);
  addLog('practice lot closed — the clerk can now open every envelope');
  render();
}

async function openPracticeEnvelopes() {
  const data = state.practice;
  if (state.mode !== 'practice' || !data?.lot?.settled || !data.result || state.reveal?.practice) return;
  const { winnerIndex, secondPrice, resolution } = data.result;
  let priced = false;
  const commitReveal = () => {
    if (priced) return;
    priced = true;
    commitPracticeReveal(data, winnerIndex, secondPrice);
  };
  const idBySeat = ['count', 'donna', 'gobbo', 'player'];
  const seats = [CHARACTERS[0].name, CHARACTERS[1].name, CHARACTERS[2].name, 'You'].map((name, index) => ({
    name,
    bid: data.bids[index],
    voided: !!resolution?.voided?.[idBySeat[index]],
  }));
  await playOpeningRitualInteractive({
    seats,
    winnerIndex,
    secondPrice,
    onPriced: commitReveal,
  });
  commitReveal();
  speakReactionsOnce(`practice-${data.meta.lotId}`, practiceReactions(data, state.reveal));
}

// voice is the personality channel: reaction lines sound once per reveal,
// in speaker order, even though their text lives inside the details drawer.
// while a voice sounds, its mask leans in — audio.js names clips by character.
const SPEAKER_BY_PREFIX = { veridio: 'Count Veridio', donna: 'Donna Superba', gobbo: 'Il Gobbo' };
window.addEventListener('vickrey-speech', (event) => {
  const { clip, active } = event.detail || {};
  const prefix = String(clip || '').split('-')[0];
  const name = SPEAKER_BY_PREFIX[prefix];
  if (!name) return;
  const next = active ? name : null;
  if (state.speakingName === next) return;
  state.speakingName = next;
  render();
});

const spokenReveals = new Set();
function speakReactionsOnce(key, reactions) {
  if (!reactions?.length || spokenReveals.has(key)) return;
  const clips = clipsForReactions(reactions);
  if (!clips.length) return;
  spokenReveals.add(key);
  setTimeout(() => playVoiceSequence(clips), 700);
}

function commitPracticeReveal(data, winnerIndex, secondPrice) {
  const valuation = Number(data.meta.commission || commissionForLot(data.meta));
  const fines = data.result?.resolution?.fines?.player || 0;
  const delta = (winnerIndex === 3 ? valuation - Number(secondPrice) : 0) - fines;
  if (!data.result.recorded) {
    data.result.profit = delta;
    data.result.recorded = true;
    state.practiceSeries.purse += delta;
    state.practiceSeries.history.push({
      lotId: data.meta.lotId,
      title: data.meta.title,
      winnerIndex,
      secondPrice,
      valuation,
      delta,
      fines,
      unverifiedCheats: data.result?.resolution?.unverifiedCheats || [],
      caughtRedHanded: (data.result?.resolution?.events || []).some((e) => e.type === 'player-caught'),
      accusationCorrect: (data.result?.resolution?.events || []).some((e) => e.type === 'opponent-caught'),
      accusationWrong: (data.result?.resolution?.events || []).some((e) => e.type === 'false-accusation'),
    });
  }
  state.reveal = {
    winnerIndex,
    winnerName: winnerIndex === 3 ? 'You' : CHARACTERS[winnerIndex].name,
    secondPrice: String(secondPrice),
    practice: true,
    allBids: [...data.bids],
    presented: false,
  };
  markPracticeCompletion();
  addLog(`practice clerk opened all four paper envelopes · round delta ${formatSignedDucats(delta)}`);
  render();
}

window.__vickrey = { state, ensureFhevm, render, startPractice, nextPracticeLot, sealPracticeBid, closePracticeLot, openPracticeEnvelopes, audioDebug, unlockAudio, startAmbient, rituals: { playPaperSealRitual, startCipherRitual, startWaxRitual, playOpeningRitual, playPerfectOpeningInteractive } };

app.addEventListener('input', (event) => {
  if (event.target.id === 'knife-input') {
    state.knifeBid = event.target.value;
    const n = Number(state.knifeBid);
    const valid = Number.isInteger(n) && n >= 1 && n <= 999;
    if (valid !== state.knifeBidValid) {
      state.knifeBidValid = valid;
      const btn = document.querySelector('[data-knife-hold]');
      if (btn) btn.disabled = !valid;
    }
  }
  if (event.target.matches('[data-bid-input]')) {
    state.draftBid = event.target.value;
    if (state.error?.startsWith('Choose a bid') || state.error?.startsWith('Whole ducats')) {
      state.error = null;
      document.querySelector('.dock-error')?.remove();
    }
  }
});

app.addEventListener('click', async (event) => {
  const control = event.target.closest('[data-action]');
  if (!control) return;
  const action = control.dataset.action;

  if (action === 'toggle-mute') {
    unlockAudio();
    toggleMuted();
    render();
    return;
  }
  if (action === 'connect') await connectWallet();
  if (action === 'welcome-practice') {
    dismissWelcome();
    startPractice();
  }
  if (action === 'welcome-enter') {
    dismissWelcome();
    render();
  }
  if (action === 'start-practice') startPractice();
  if (action === 'leave-practice') leavePractice();
  if (action === 'practice-seal') await sealPracticeBid();
  if (action === 'practice-close') closePracticeLot();
  if (action === 'practice-open') await openPracticeEnvelopes();
  if (action === 'next-practice-lot') nextPracticeLot();
  if (action === 'evening-close') {
    state.eveningClose = true;
    render();
  }
  if (action === 'sign-name') {
    const input = document.querySelector('[data-name-input]');
    const name = String(input?.value || '').trim().slice(0, 24);
    if (name) {
      state.career = { ...state.career, name };
      saveCareer(state.career);
      render();
      // the clerk reads the new signature aloud — live voice says the
      // actual name; the prebaked line is the seamless fallback
      setTimeout(() => speakClerk('signed', name), 900);
      prefetchClerkLine('returning', name);
    }
  }
  if (action === 'copy-testimony') {
    const text = eveningTestimony({ series: state.practiceSeries, career: state.career, dateKey: tonightKey() });
    navigator.clipboard?.writeText(text).then(() => {
      state.testimonyCopied = true;
      render();
      setTimeout(() => { state.testimonyCopied = false; render(); }, 2600);
    }).catch(() => {});
  }
  if (action === 'copy-seal-testimony') {
    const data = state.lotData;
    const reveal = state.reveal;
    if (data && reveal) {
      const evaluation = state.account ? evaluateLot(data, state.account) : null;
      const won = evaluation?.userSeat >= 0 && reveal.winnerIndex === evaluation.userSeat;
      const text = sealTestimony({
        title: data.meta.title || 'a sealed lot',
        estimate: data.meta.estimate,
        won,
        price: reveal.secondPrice,
        career: state.career,
      });
      navigator.clipboard?.writeText(text).then(() => {
        state.testimonyCopied = true;
        render();
        setTimeout(() => { state.testimonyCopied = false; render(); }, 2600);
      }).catch(() => {});
    }
  }
  if (action === 'evening-go-onchain') {
    leavePractice();
    if (window.ethereum) await connectWallet();
  }
  if (action === 'refresh') await refreshLots();
  if (action === 'seal-bid') await sealBid();
  if (action === 'submit-prepared') await submitPreparedBid();
  if (action === 'discard-prepared') discardPreparedBid();
  if (action === 'settle') await settleLot();
  if (action === 'decrypt-results') await decryptResults();
  if (action === 'decrypt-own') await decryptOwnBid();
  if (action === 'select-lot') {
    const nextLotId = Number(control.dataset.lotId);
    if (nextLotId !== state.selectedLotId) clearLotArtifacts();
    state.selectedLotId = nextLotId;
    state.lotData = state.candidates.find((candidate) => candidate.meta.lotId === state.selectedLotId) || state.lotData;
    render();
  }
  if (action === 'dismiss-error') {
    state.error = null;
    render();
  }
  if (action === 'toggle-ledger') {
    state.ledgerOpen = !state.ledgerOpen;
    render();
  }
  if (action === 'inspect-lot') {
    state.inspecting = { kind: 'lot' };
    render();
  }
  if (action === 'inspect-opponent') {
    state.inspecting = { kind: 'opponent', index: Number(control.dataset.opponentIndex || 0) };
    render();
  }
  if (action === 'close-inspect') {
    state.inspecting = null;
    render();
  }
  if (action === 'focus-bid') {
    document.querySelector('[data-bid-input]')?.focus();
  }
  if (action === 'accuse-rival') {
    const rival = control.dataset.rival;
    state.accusation = state.accusation === rival ? null : rival;
    addLog(state.accusation ? `you name ${rival} before the clerk — the envelope will be verified` : 'the accusation is withdrawn');
    render();
  }
  if (action === 'knife-open') {
    state.knifeOpen = true;
    state.knifeTarget = null;
    render();
  }
  if (action === 'knife-close') {
    state.knifeOpen = false;
    stopKnifeLoop();
    render();
  }
  if (action === 'knife-target') {
    state.knifeTarget = control.dataset.rival;
    render();
    setTimeout(() => document.getElementById('knife-input')?.focus(), 30);
  }
  if (action === 'copy-contract') {
    try {
      await navigator.clipboard.writeText(CONTRACT_ADDRESS);
      control.textContent = 'copied';
      setTimeout(render, 900);
    } catch (_) {
      window.open(`${EXPLORER}/address/${CONTRACT_ADDRESS}`, '_blank', 'noopener');
    }
  }
});

app.addEventListener('pointerdown', (event) => {
  if (!event.target.closest('[data-knife-hold]')) return;
  event.preventDefault();
  if (!state.knifeBidValid || state.forge) return;
  knifeLoop.holding = true;
  startKnifeLoop();
});
window.addEventListener('pointerup', () => {
  if (knifeLoop.holding) knifeLoop.holding = false;
});
window.addEventListener('pointercancel', () => {
  if (knifeLoop.holding) knifeLoop.holding = false;
});

window.addEventListener('resize', syncStageMeasurements);

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && state.ledgerOpen) {
    state.ledgerOpen = false;
    render();
  } else if (event.key === 'Escape' && state.inspecting) {
    state.inspecting = null;
    render();
  }
});

if (window.ethereum) {
  window.ethereum.on?.('accountsChanged', () => window.location.reload());
  window.ethereum.on?.('chainChanged', () => window.location.reload());
}

[astrolabeArtUrl, fanArtUrl, reliquaryArtUrl, clockArtUrl].forEach((src) => {
  const image = new Image();
  image.src = src;
});

render();
