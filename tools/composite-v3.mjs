// Composite the user's narration take onto the v3 plate.
// - 0-10s: user footage full-frame (cover-cropped), plate audio ducked low
// - 10s+: user shrinks to a bottom-left circle with a thin gold ring;
//   user voice becomes the primary audio, game bed ducked underneath
// - voice sync: user audio is aligned so that speech onset lands near 0.4s
//   (first caption); the pipeline measures the leading silence and trims it.
//
// Usage: node composite-v3.mjs <take-video-or-audio> [outName]
import fs from 'fs';
import { execFileSync, execSync } from 'child_process';

const REC = '/tmp/v3rec';
const PLATE = process.env.PLATE || 'submission/video/vickrey-plate-v3.mp4';
const take = process.argv[2];
const out = process.argv[3] || 'submission/video/vickrey-pitch-v3.mp4';
if (!take || !fs.existsSync(take)) { console.error('usage: node composite-v3.mjs <take-file>'); process.exit(1); }
if (!fs.existsSync(PLATE) && fs.existsSync(`${REC}/plate-v3.mp4`)) {
  // fall back to the rec dir copy
}

const probe = (f, entry) => execFileSync('ffprobe', ['-v','error','-show_entries',entry,'-of','csv=p=0', f]).toString().trim();
const dur = (f) => parseFloat(probe(f, 'format=duration'));

// ---- 1. measure the take: duration + leading silence ----
const takeDur = dur(take);
console.log('take duration', takeDur.toFixed(1));
// detect first non-silent moment (voice onset) with ffmpeg silencedetect
const sd = execSync(`ffmpeg -i "${take}" -af silencedetect=noise=-35dB:d=0.25 -f null - 2>&1 || true`).toString();
const m = sd.match(/silence_start:0\s/) || sd.match(/silence_end:\s*([\d.]+)/);
// leading silence end = first silence_end if silence starts at 0
let onset = 0;
const seMatches = [...sd.matchAll(/silence_end:\s*([\d.]+)/g)];
const ssMatches = [...sd.matchAll(/silence_start:\s*([\d.]+)/g)];
if (ssMatches.length && parseFloat(ssMatches[0][1]) < 0.05 && seMatches.length) {
  onset = parseFloat(seMatches[0][1]);
}
console.log('voice onset at', onset.toFixed(2), 's — trimming so speech starts at 0.3s of output');

// ---- 2. build the composite with ffmpeg filter_complex ----
// plate: 1920x1080. user video: scaled to cover for 0-10s, circle after.
const hasVideo = probe(take, 'stream=codec_type').includes('video');
const platePath = fs.existsSync(PLATE) ? PLATE : `${REC}/plate-v3.mp4`;

const CIRCLE = 220; // circle diameter px
const CX = 150, CY = 1080 - 150 - 0; // circle center offsets from bottom-left

// The approach: single ffmpeg pass, split user stream for the two phases.
// Phase A (0-10): user covers frame (with a quick crossfade in/out).
// Phase B (10+): circular cropped overlay bottom-left.
// Audio: user voice (delayed to align onset) + plate audio ducked.

const offsetSecs = Math.max(0, onset - 0.3); // trim leading silence so voice starts ~0.3s
const voiceDelay = 0; // onset already aligned to 0.3 by the trim

console.log('preparing circular overlay pass...');

// pass 1: user take -> circular masked prores with alpha, trimmed and padded to plate length
const circMov = `${REC}/user-circle.mov`;
if (hasVideo) {
  // circular mask via geq on luma alpha: alpha=255 inside circle else 0
  execFileSync('ffmpeg', ['-y','-loglevel','error','-ss', offsetSecs.toFixed(3), '-i', take,
    '-vf', `scale=${CIRCLE}:${CIRCLE}:force_original_aspect_ratio=increase,crop=${CIRCLE}:${CIRCLE},format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte((X-${CIRCLE/2})*(X-${CIRCLE/2})+(Y-${CIRCLE/2})*(Y-${CIRCLE/2}),${(CIRCLE/2)*(CIRCLE/2)}),255,0)'`,
    '-t', '63', '-an', '-c:v', 'qtrle', circMov]);
}

// pass 2: full-frame cover segment (first 10s)
const coverMov = `${REC}/user-cover.mp4`;
if (hasVideo) {
  execFileSync('ffmpeg', ['-y','-loglevel','error','-ss', offsetSecs.toFixed(3), '-i', take,
    '-vf', 'scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,setsar=1',
    '-t', '10.2', '-an', '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-pix_fmt', 'yuv420p', coverMov]);
}

// pass 3: final composite
const inputs = ['-i', platePath];
if (hasVideo) inputs.push('-i', coverMov, '-i', circMov);
inputs.push('-i', take);

const fc = hasVideo
  ? `[0:v][1:v]overlay=0:0:enable='lt(t,10)'[va];` +
    `[va][2:v]overlay=260:800:enable='gte(t,10)'[vout];` +
    `[0:a]volume=0.55[bed];` +
    `[3:a]atrim=start=${offsetSecs},asetpts=PTS-STARTPTS,aresample=48000[voice];` +
    `[voice][bed]amix=inputs=2:duration=first:weights='1 0.55'[aout]`
  : `[0:v]copy[vout];[0:a]volume=0.55[bed];[1:a]aresample=48000[voice];[voice][bed]amix=inputs=2:duration=first[aout]`;

const args = ['-y','-loglevel','error', ...inputs,
  '-filter_complex', fc,
  '-map', '[vout]', '-map', '[aout]',
  '-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p',
  '-c:a','aac','-b:a','160k','-t','72.7', out];
execFileSync('ffmpeg', args);
console.log('COMPOSITE_DONE', out, dur(out).toFixed(1) + 's');
