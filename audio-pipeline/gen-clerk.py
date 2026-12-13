#!/usr/bin/env python3
"""Cast the clerk and generate his prebaked fallback clips.

The clerk is the runtime-voice character: at runtime a Cloudflare worker
generates personalized lines live. These prebaked clips are the strong
fallback — the same lines without the player's name — so the feature never
depends on credits being available.

Voice casting: tries ElevenLabs Voice Design for a bespoke voice; falls back
to a premade voice if the design API is unavailable on this key. The chosen
voice id is written to clerk-voice.json — the runtime worker reads the same
file so live generation and fallback clips are always the same voice.
"""
import json, os, sys, time, hashlib, urllib.request, base64

KEY = open(os.environ.get('EL_KEY_FILE', os.path.expanduser('~/.vickrey-el-key'))).read().strip()
OUT = os.environ.get('VICKREY_AUDIO_WORK', '/tmp/vickrey-audio') + '/gen'
MANIFEST = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'manifest.json')
CLERK_META = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'clerk-voice.json')
os.makedirs(OUT, exist_ok=True)

PREMADE_FALLBACK = {'voice_id': 'zcAOhNBS3c14rBihAFp1', 'source': 'premade-giovanni'}

DESCRIPTION = ('An elderly Venetian auction house clerk. Male, aged, dry and precise, '
               'low-pitched, measured and formal, with a faint amused warmth underneath. '
               'Unhurried — a man who has catalogued ten thousand secrets and been surprised by none of them.')
PREVIEW_TEXT = ('Ah. A returning hand. The patrons remember you. Take your chair. '
                'Hm. A name the stairwells can carry. The book will remember.')

# The runtime templates — the worker builds personalized versions by prefixing
# the player's signed name. Fallbacks are the same lines without the name.
BEATS = {
    'signed': {
        'template': '{name} — hm. A name the stairwells can carry. The book will remember.',
        'fallback': 'Hm. A name the stairwells can carry. The book will remember.',
    },
    'returning': {
        'template': '{name}. The patrons remember you. Take your chair.',
        'fallback': 'Ah. A returning hand. The patrons remember you. Take your chair.',
    },
}

def post(url, payload):
    req = urllib.request.Request(url, data=json.dumps(payload).encode(),
        headers={'xi-api-key': KEY, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()

def cast_voice():
    """Try Voice Design; return {'voice_id', 'source'}."""
    status, body = post('https://api.elevenlabs.io/v1/text-to-voice/create-previews', {
        'voice_description': DESCRIPTION,
        'text': PREVIEW_TEXT,
    })
    if status != 200:
        print(f'voice-design previews unavailable ({status}); using premade fallback', flush=True)
        return dict(PREMADE_FALLBACK)
    try:
        data = json.loads(body)
        previews = data.get('previews') or []
        if not previews:
            print('voice-design returned no previews; using premade fallback', flush=True)
            return dict(PREMADE_FALLBACK)
        gen_id = previews[0]['generated_voice_id']
        # save preview audio so the user can audition it later
        if previews[0].get('audio_base_64'):
            open(f'{OUT}/clerk-audition.mp3', 'wb').write(base64.b64decode(previews[0]['audio_base_64']))
        status2, body2 = post('https://api.elevenlabs.io/v1/text-to-voice', {
            'voice_name': 'vickrey-clerk',
            'voice_description': DESCRIPTION,
            'generated_voice_id': gen_id,
        })
        if status2 in (200, 201):
            voice_id = json.loads(body2).get('voice_id')
            if voice_id:
                print(f'voice-designed clerk cast: {voice_id}', flush=True)
                return {'voice_id': voice_id, 'source': 'voice-design'}
        # unsaved generated ids still work directly in TTS — prefer the bespoke
        # voice over a premade one even if library save is not permitted
        print(f'voice-design save failed ({status2}); using unsaved generated id {gen_id}', flush=True)
        return {'voice_id': gen_id, 'source': 'voice-design-unsaved'}
    except Exception as e:
        print(f'voice-design error {e}; using premade fallback', flush=True)
    return dict(PREMADE_FALLBACK)

def tts(voice_id, text, out_path):
    payload = {'text': text, 'model_id': 'eleven_v4',
               'voice_settings': {'stability': 0.55, 'similarity_boost': 0.75, 'style': 0.45, 'use_speaker_boost': True}}
    status, body = post(f'https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128', payload)
    if status == 200 and len(body) > 1000:
        open(out_path, 'wb').write(body)
        return True
    print(f'FAIL tts: {status} {body[:160]}', flush=True)
    return False

manifest = json.load(open(MANIFEST)) if os.path.exists(MANIFEST) else {'files': {}}

def record(name, spec, path, status):
    h = hashlib.sha256(json.dumps(['voice', spec], sort_keys=True).encode()).hexdigest()[:16]
    manifest['files'][name] = {'hash': h, 'kind': 'voice', 'spec': spec, 'path': path, 'status': status}
    json.dump(manifest, open(MANIFEST, 'w'), indent=1)

clerk = cast_voice()
json.dump({**clerk, 'beats': {k: v['template'] for k, v in BEATS.items()}}, open(CLERK_META, 'w'), indent=1)

ok = True
for beat, spec in BEATS.items():
    name = f'clerk-{beat}-generic'
    path = f'{OUT}/{name}.mp3'
    if tts(clerk['voice_id'], spec['fallback'], path):
        record(name, {'voice': clerk['voice_id'], 'text': spec['fallback'], 'char': 'clerk'}, path, 200)
        print(f'{name}: ok', flush=True)
    else:
        ok = False
    time.sleep(0.4)

# QC sample — a personalized take so the user can hear the runtime cadence
# without spending runtime credits. Not shipped in the bundle.
tts(clerk['voice_id'], BEATS['signed']['template'].format(name='Papa Jimjams'), f'{OUT}/clerk-qc-personalized.mp3')

sys.exit(0 if ok else 1)
