#!/usr/bin/env python3
"""Master generated takes: trim, loudness-normalize per family, fold the music loop, screen."""
import json, os, subprocess, sys

GEN = os.environ.get('VICKREY_AUDIO_WORK', '/tmp/vickrey-audio') + '/gen'
OUTDIR = sys.argv[1] if len(sys.argv) > 1 else '/tmp/vickrey-audio/mastered'
os.makedirs(OUTDIR, exist_ok=True)

TARGETS = {'voice': -19.0, 'sfx': -21.0, 'music': -28.0}

def run(args):
    return subprocess.run(args, capture_output=True, text=True)

def duration(path):
    r = run(['ffprobe', '-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', path])
    return float(r.stdout.strip())

def measure(path):
    r = run(['ffmpeg', '-i', path, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'])
    txt = r.stderr
    i = txt.rindex('{')
    j = txt.rindex('}') + 1
    d = json.loads(txt[i:j])
    return {'in_i': float(d['input_i']), 'in_tp': float(d['input_tp']), 'in_lra': float(d['input_lra']), 'in_thresh': float(d['input_thresh'])}

def astats(path):
    r = run(['ffmpeg', '-i', path, '-af', 'astats=measure_overall=Peak_level+Flat_factor:measure_perchannel=none', '-f', 'null', '-'])
    peak = flat = None
    for line in r.stderr.splitlines():
        if 'Peak level dB' in line: peak = float(line.split()[-1])
        if 'Flat factor' in line: flat = float(line.split()[-1])
    return peak, flat

manifest = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'manifest.json')))
report = []
rejects = []

for name, meta in sorted(manifest['files'].items()):
    kind, src = meta['kind'], meta['path']
    if not os.path.exists(src) or os.path.getsize(src) < 1000:
        rejects.append((name, 'missing-or-tiny source')); continue
    target = TARGETS[kind]
    out = f'{OUTDIR}/{name}.mp3'

    if kind == 'voice':
        # trim silence at both ends, then normalize
        af = ('silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,'
              'areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,'
              f'loudnorm=I={target}:TP=-1.5:LRA=11')
        r = run(['ffmpeg', '-y', '-v', 'error', '-i', src, '-af', af, '-codec:a', 'libmp3lame', '-b:a', '128k', out])
    elif kind == 'sfx':
        af = f'loudnorm=I={target}:TP=-1.5:LRA=11'
        r = run(['ffmpeg', '-y', '-v', 'error', '-i', src, '-af', af, '-codec:a', 'libmp3lame', '-b:a', '128k', out])
    else:  # music — fold the loop, then normalize
        dur = duration(src)
        f = 4.0  # fold seconds
        end = dur - 0.05
        body_end = dur - f
        filt = (f'[0:a]atrim=start={f}:end={body_end},asetpts=PTS-STARTPTS[body];'
                f'[0:a]atrim=start={body_end}:end={end},asetpts=PTS-STARTPTS[tail];'
                f'[0:a]atrim=start=0:end={f},asetpts=PTS-STARTPTS[head];'
                f'[tail][head]acrossfade=d={f}:c1=tri:c2=tri[fold];'
                f'[body][fold]concat=n=2:v=0:a=1[pre];'
                f'[pre]loudnorm=I={target}:TP=-2:LRA=11[out]')
        r = run(['ffmpeg', '-y', '-v', 'error', '-i', src, '-filter_complex', filt, '-map', '[out]', '-codec:a', 'libmp3lame', '-b:a', '160k', out])

    if r.returncode != 0 or not os.path.exists(out):
        rejects.append((name, 'ffmpeg: ' + r.stderr[-150:])); continue

    # screen: re-measure after encode+decode
    m = measure(out)
    peak, flat = astats(out)
    dur = duration(out)
    flags = []
    if peak is not None and peak > -1.0: flags.append(f'hot peak {peak}')
    if flat is not None and flat > 1.0: flags.append(f'clipping flat={flat}')
    if kind == 'voice' and dur < 0.6: flags.append(f'suspiciously short {dur:.2f}s')
    if kind == 'voice' and dur > 8.0: flags.append(f'suspiciously long {dur:.2f}s')
    status = 'REJECT: ' + '; '.join(flags) if flags else 'ok'
    report.append({'name': name, 'kind': kind, 'dur': round(dur, 2), 'lufs': m['in_i'], 'tp': m['in_tp'], 'peak': peak, 'status': status})
    if flags: rejects.append((name, '; '.join(flags)))

print(f"{'file':28s} {'kind':6s} {'dur':>5s} {'lufs':>6s} {'tp':>6s}  status")
for row in report:
    print(f"{row['name']:28s} {row['kind']:6s} {row['dur']:5.2f} {row['lufs']:6.1f} {row['tp']:6.1f}  {row['status']}")
print(f'--- mastered={len(report) - len(rejects)} rejected={len(rejects)}')
json.dump(report, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'master-report.json'), 'w'), indent=1)
