#!/usr/bin/env python3
"""Generate all Vickrey voice lines, sfx, and music from ElevenLabs.
Specs hashed into a manifest; skips anything already generated (buy once).
"""
import json, os, subprocess, sys, time, hashlib, urllib.request

KEY = open(os.environ.get('EL_KEY_FILE', os.path.expanduser('~/.vickrey-el-key'))).read().strip()
OUT = os.environ.get('VICKREY_AUDIO_WORK', '/tmp/vickrey-audio') + '/gen'
MANIFEST = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'manifest.json')

VOICES = {
    'veridio': 'JBFqnCBsd6RMkjVDRZzb',  # George — warm captivating storyteller, middle-aged
    'donna':   'EXAVITQu4vr4xnSDxMaL',  # Sarah — mature, confident
    'gobbo':   'N2lVS1w4EtoT3dr4eOWO',  # Callum — husky trickster
}

# lines keyed exactly as the game will call them: speaker-linenumber
LINES = [
    # Count Veridio — measured, precise, aristocratic
    ('veridio', 'listened',      'You listened to the object.'),
    ('veridio', 'invoice',       'Glory still receives an invoice.'),
    ('veridio', 'remember',      'The room will remember the invoice.'),
    ('veridio', 'price',         'A thing has a price. I merely listened.'),
    ('veridio', 'vanity',        'Exactness is its own vanity.'),
    ('veridio', 'honest-room',   'At last, a room as honest as arithmetic.'),
    # Donna Superba — velvet, dangerous, appetite
    ('donna',   'glory',         'At last, somebody understands glory.'),
    ('donna',   'timid',         'A timid victory is still a victory.'),
    ('donna',   'worth',         'Worth is what the room remembers.'),
    ('donna',   'pale',          'Arithmetic dressed as victory. How pale.'),
    ('donna',   'kneels',        'Even mathematics kneels to appetite.'),
    # Il Gobbo — dry, low, patient
    ('gobbo',   'knife',         'Careful. You bid like a knife.'),
    ('gobbo',   'sharp-can',     'Low hands can carry sharp envelopes.'),
    ('gobbo',   'sharp-still',   'Low hands still carry sharp envelopes.'),
    ('gobbo',   'arithmetic',    'No paper to bend. Only arithmetic.'),
    ('gobbo',   'bent',          'No paper to bend. So I bent the number.'),
]

SFX = [
    ('wax-crack', 'single sharp wax seal cracking and snapping in half, crisp intimate close-mic foley, hard sealing wax break, short dry room', 1.2),
    ('wax-press', 'a brass stamp pressing slowly into soft warm sealing wax, gentle squashy press with a soft wooden thud, intimate close-mic foley', 1.6),
    ('paper-fold', 'thick parchment paper being folded once, soft crisp crease, intimate close-mic foley, quiet room', 1.4),
    ('envelope-flutter', 'a single sheet of heavy paper sliding across a wooden table, soft flutter, short', 1.2),
]

MUSIC = [
    ('table-ambient', 'dark baroque chamber ambiance, sparse solo harpsichord improvising slowly over a low sustained cello drone, venetian candlelit intrigue, mysterious restrained elegant, very quiet, no percussion, no strong melody, continuous seamless bed', 90),
]

def post(url, payload, binary=True):
    req = urllib.request.Request(url, data=json.dumps(payload).encode(),
        headers={'xi-api-key': KEY, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()

manifest = json.load(open(MANIFEST)) if os.path.exists(MANIFEST) else {'files': {}}

def spec_hash(kind, spec):
    return hashlib.sha256(json.dumps([kind, spec], sort_keys=True).encode()).hexdigest()[:16]

def record(name, kind, spec, path, status):
    h = spec_hash(kind, spec)
    manifest['files'][name] = {'hash': h, 'kind': kind, 'spec': spec, 'path': path, 'status': status}
    json.dump(manifest, open(MANIFEST, 'w'), indent=1)

todo_voices = [(c, k, t) for c, k, t in LINES]
done = skipped = failed = 0
for char, key, text in todo_voices:
    name = f'{char}-{key}'
    spec = {'voice': VOICES[char], 'text': text, 'char': char}
    h = spec_hash('voice', spec)
    path = f'{OUT}/{name}.mp3'
    if manifest['files'].get(name, {}).get('hash') == h and os.path.exists(path):
        skipped += 1; continue
    payload = {'text': text, 'model_id': 'eleven_multilingual_v2',
               'voice_settings': {'stability': 0.55, 'similarity_boost': 0.75, 'style': 0.45, 'use_speaker_boost': True}}
    status, body = post(f'https://api.elevenlabs.io/v1/text-to-speech/{VOICES[char]}?output_format=mp3_44100_128', payload)
    if status == 200 and len(body) > 1000:
        open(path, 'wb').write(body)
        record(name, 'voice', spec, path, status)
        done += 1
        print(f'voice {name}: {len(body)}b', flush=True)
    else:
        record(name, 'voice', spec, path, status)
        failed += 1
        print(f'FAIL voice {name}: {status} {body[:120]}', flush=True)
    time.sleep(0.4)

for name, prompt, dur in SFX:
    spec = {'prompt': prompt, 'duration': dur}
    h = spec_hash('sfx', spec)
    path = f'{OUT}/{name}.mp3'
    if manifest['files'].get(name, {}).get('hash') == h and os.path.exists(path):
        skipped += 1; continue
    status, body = post('https://api.elevenlabs.io/v1/sound-generation',
                        {'text': prompt, 'duration_seconds': dur, 'prompt_influence': 0.4})
    if status == 200 and len(body) > 1000:
        open(path, 'wb').write(body)
        record(name, 'sfx', spec, path, status)
        done += 1
        print(f'sfx {name}: {len(body)}b', flush=True)
    else:
        record(name, 'sfx', spec, path, status)
        failed += 1
        print(f'FAIL sfx {name}: {status} {body[:120]}', flush=True)
    time.sleep(0.4)

for name, prompt, secs in MUSIC:
    spec = {'prompt': prompt, 'length_ms': secs * 1000}
    h = spec_hash('music', spec)
    path = f'{OUT}/{name}.mp3'
    if manifest['files'].get(name, {}).get('hash') == h and os.path.exists(path):
        skipped += 1; continue
    status, body = post('https://api.elevenlabs.io/v1/music',
                        {'prompt': prompt, 'music_length_ms': secs * 1000})
    if status == 200 and len(body) > 10000:
        open(path, 'wb').write(body)
        record(name, 'music', spec, path, status)
        done += 1
        print(f'music {name}: {len(body)}b', flush=True)
    else:
        record(name, 'music', spec, path, status)
        failed += 1
        print(f'FAIL music {name}: {status} {body[:150]}', flush=True)

print(f'--- done={done} skipped={skipped} failed={failed}')
