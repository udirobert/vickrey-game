// V3 plate assembler — stitches per-segment captures into the 72.9s pitch
// plate: game inset in a black matte, captions burned in the bottom bar on
// the exact v2 timeline, per-segment game audio concatenated underneath.
// Data-driven: the SECTIONS manifest maps output windows to source segments
// and alignment beats; retuning = editing numbers.
//
// Usage: node assemble-v3.mjs  (expects /tmp/v3rec/<seg>-video.webm, <seg>-audio.webm, beats.json)
// Emits /tmp/v3rec/plate-v3.mp4
import fs from 'fs';
import { execFileSync } from 'child_process';

const REC = '/tmp/v3rec';
const FPS = 30;

// output timeline windows (seconds) — the v2 caption timeline
const SECTIONS = [
  // [name, srcSeg, outStart, outEnd, inMode] — inMode: [beatName, offset] or [null, absIn]
  { name: 'hook',      src: '00-hook',       out: [0.0, 10.0],  align: ['hook-settled', -2.6], dim: true },
  { name: 'entry',     src: '01-entry',      out: [10.0, 15.0], align: ['enter-tap', -0.6] },
  { name: 'sealflow',  src: '02-bidtype',    out: [15.0, 26.2], align: ['type-start', -0.5] },
  { name: 'paperopen', src: '03-paperopen',  out: [26.2, 31.4], align: ['open-tap', -0.2] },
  { name: 'verdict',   src: '04-verdict',    out: [31.4, 43.9], align: ['verdict-shown', -1.6] },
  { name: 'cipher',    src: '05-cipher',     out: [44.0, 49.9], align: ['cipher-start', -0.4] },
  { name: 'wax',       src: '06-waxsign',    out: [49.9, 53.9], align: ['wax-signed', -0.9] },
  { name: 'perfect',   src: '07-perfectopen',out: [53.9, 59.3], align: ['loser-try', -0.5] },
  { name: 'endcard',   src: '08-endcard',    out: [59.3, 72.9], align: ['endcard-quiet', -0.3] },
];

// captions — verbatim v2 timeline
const CAPTIONS = [
  [0.4, 4.1,   "A Vickrey auction can't exist\non a transparent blockchain."],
  [4.3, 7.2,   "Every bid is public —\nso nobody can bid honestly."],
  [7.4, 9.8,   "So I built one where the losing bids\nstay encrypted forever."],
  [10.4, 14.2, "Four chairs. One object.\nOne secret number each."],
  [14.9, 19.4, "Highest bid wins —\nbut pays the second price."],
  [20.0, 25.6, "Practice first: paper seals.\nAnd paper can be opened."],
  [26.6, 30.4, "The clerk exposes every losing bid.\nYour mistakes are public."],
  [31.6, 34.6, "And the table talks back."],
  [44.4, 47.6, "Onchain, watch the digits scramble —\nthat is the encryption, running in your browser."],
  [47.8, 49.7, "Plaintext never touches the chain."],
  [50.0, 53.4, "The wax presses when you sign.\nNot before."],
  [54.0, 56.4, "At the verdict —\nonly the winner's wax cracks."],
  [56.6, 59.2, "The losing envelopes never open.\nCryptographically, they can't."],
  [59.5, 61.8, "Sealed auctions are impossible\nwhen every state is public."],
  [62.1, 64.9, "FHE doesn't just protect this game.\nIt makes it possible."],
  [66.0, 69.5, "Vickrey — The Perfect Seal.\nLive on Sepolia."],
  [70.0, 72.4, "Take chair four."],
];

// per-segment beats: beats.json is a flat list across the run — regroup by
// re-reading per-segment beat files if present, else use the flat file with
// segment attribution impossible. Simplest robust: the driver writes beats
// per segment as <seg>-beats.json in future; for now tolerate missing beats
// by falling back to time 0 alignment.
function beatsFor(seg) {
  try { return JSON.parse(fs.readFileSync(`${REC}/${seg}-beats.json`, 'utf8')); }
  catch { return []; }
}
const beatTime = (seg, name) => {
  const b = beatsFor(seg).find(([n]) => n === name);
  return b ? b[1] : null;
};

const dur = (f) => parseFloat(execFileSync('ffprobe', ['-v','error','-show_entries','format=duration','-of','csv=p=0', f]).toString().trim());

// ---- build normalized chunks ----
const chunkFiles = [];
const chunkAudios = [];
for (const s of SECTIONS) {
  const vid = `${REC}/${s.src}-video.webm`;
  const aud = `${REC}/${s.src}-audio.webm`;
  if (!fs.existsSync(vid)) { console.error('MISSING', vid); process.exit(1); }
  const [beatName, off] = s.align;
  let inPt = 0;
  if (beatName) {
    const bt = beatTime(s.src, beatName);
    inPt = bt == null ? Math.max(0, -off) : Math.max(0, bt + off);
  }
  const outLen = s.out[1] - s.out[0];
  const srcDur = dur(vid);
  const avail = srcDur - inPt;
  console.log(`${s.name}: in=${inPt.toFixed(2)} need=${outLen.toFixed(1)} avail=${avail.toFixed(1)}${avail < outLen ? ' SHORT->freeze-pad' : ''}`);

  // video: normalize VFR->CFR first, trim, freeze-pad in the SAME chain when
  // the source is short (tpad only behaves after fps normalization), scale
  // into the 80%-width matte, optional dim for the hook plate.
  const dimFilter = s.dim ? ',eq=brightness=-0.28:saturation=0.8' : '';
  const padNeeded = Math.max(0, outLen - avail);
  // ffmpeg 7.0's tpad is broken; loop<size=1> clones the final frame instead
  const loopF = padNeeded > 0.05 ? `,loop=loop=${Math.ceil((padNeeded + 0.2) * FPS)}:size=1` : '';
  const vf = `fps=${FPS}${loopF},scale=1536:-2,pad=1920:1080:(ow-iw)/2:72:black,setsar=1${dimFilter}`;
  const chunk = `${REC}/chunk-${s.name}.mp4`;
  execFileSync('ffmpeg', ['-y','-loglevel','error','-ss', inPt.toFixed(3),'-i', vid,
    '-vf', vf, '-t', outLen.toFixed(3), '-an', '-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-r',String(FPS), chunk]);
  chunkFiles.push(chunk);

  // audio: the MediaRecorder can only start once the AudioContext exists,
  // so each segment's audio timeline lags its video by a per-segment delta.
  // Both end together at ctx.close, so delta = videoDur - audioDur.
  const achunk = `${REC}/achunk-${s.name}.wav`;
  if (fs.existsSync(aud) && !s.dim) {
    // MediaRecorder webms carry no duration header — normalize through wav
    const normWav = `${REC}/norm-${s.src}.wav`;
    if (!fs.existsSync(normWav)) {
      execFileSync('ffmpeg', ['-y','-loglevel','error','-i', aud, '-ac','2','-ar','48000', normWav]);
    }
    const aDur = dur(normWav);
    const delta = Math.max(0, srcDur - aDur);
    const aIn = Math.max(0, inPt - delta);
    console.log(`  audio delta=${delta.toFixed(2)} aIn=${aIn.toFixed(2)}`);
    execFileSync('ffmpeg', ['-y','-loglevel','error','-ss', aIn.toFixed(3),'-i', normWav,
      '-t', outLen.toFixed(3), '-af', 'apad', '-ac','2','-ar','48000', achunk]);
  } else {
    execFileSync('ffmpeg', ['-y','-loglevel','error','-f','lavfi','-i','anullsrc=r=48000:cl=stereo',
      '-t', outLen.toFixed(3), achunk]);
  }
  chunkAudios.push(achunk);
}

// ---- concat video + audio ----
const vlist = chunkFiles.map((f) => `file '${f}'`).join('\n');
fs.writeFileSync(`${REC}/vlist.txt`, vlist);
execFileSync('ffmpeg', ['-y','-loglevel','error','-f','concat','-safe','0','-i',`${REC}/vlist.txt`,'-c','copy',`${REC}/plate-video-only.mp4`]);

const alist = chunkAudios.map((f) => `file '${f}'`).join('\n');
fs.writeFileSync(`${REC}/alist.txt`, alist);
execFileSync('ffmpeg', ['-y','-loglevel','error','-f','concat','-safe','0','-i',`${REC}/alist.txt`,'-c','copy',`${REC}/plate-audio.wav`]);

// ---- captions as ASS, burned ----
const ts = (t) => {
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return `${h}:${String(m).padStart(2,'0')}:${sec.toFixed(2).padStart(5,'0')}`;
};
const assHeader = `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Didot,54,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1.5,0,2,10,10,30,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
const assEvents = CAPTIONS.map(([a, b, text]) =>
  `Dialogue: 0,${ts(a)},${ts(b)},Cap,,0,0,0,,${text.replace(/\n/g, '\\N')}`
).join('\n');
fs.writeFileSync(`${REC}/caps.ass`, assHeader + assEvents + '\n');

execFileSync('ffmpeg', ['-y','-loglevel','error','-i',`${REC}/plate-video-only.mp4`,'-i',`${REC}/plate-audio.wav`,
  '-vf',`ass=${REC}/caps.ass:fontsdir=/tmp/v3fonts`,'-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p',
  '-c:a','aac','-b:a','160k','-shortest',`${REC}/plate-v3.mp4`]);
console.log('PLATE_DONE', dur(`${REC}/plate-v3.mp4`).toFixed(1) + 's');
