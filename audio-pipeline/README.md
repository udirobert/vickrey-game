# Audio pipeline — Vickrey room sound

Everything the game plays is pre-generated static media in `web3/public/audio/`.
No keys in the frontend, no runtime API calls. Regeneration is driven by spec
hashes: a take whose spec is unchanged is never bought twice.

## Regenerating or recasting

1. The ElevenLabs key lives outside the repo at `~/.vickrey-el-key` (or point
   `EL_KEY_FILE` at it). Never commit it. It is scoped to Text to Speech,
   Sound Effects, and Music Generation on the owner's Creator account.
2. Edit specs in `generate.py` — voice lines, sfx prompts, music prompt — or
   change a voice id in `VOICES` to recast a character.
3. `python3 generate.py` — only new/changed specs are generated (buy once).
   Raw takes land in `$VICKREY_AUDIO_WORK/gen` (default `/tmp/vickrey-audio/gen`).
4. `python3 master.py <outdir>` — trims, loudness-normalizes per family
   (voice -19.5 LUFS, sfx -21, music -28), folds the music loop end-over-start,
   screens each take post-encode, and writes `master-report.json`.
5. Copy mastered files over `web3/public/audio/`, rebuild, verify with
   `av-verify.mjs` in a sandbox (needs playwright + a running preview).

## Casting (owner-approved, recast = one regeneration)

- Count Veridio — George `JBFqnCBsd6RMkjVDRZzb` (warm captivating storyteller)
- Donna Superba — Sarah `EXAVITQu4vr4xnSDxMaL` (mature, confident)
- Il Gobbo — Callum `N2lVS1w4EtoT3dr4eOWO` (husky trickster)

Voice lines are exactly the verdict reactions the game writes; the mapping
from line text to clip name is `VOICE_LINES` in `web3/src/audio.js`. A new
line means: write it in `main.js`, add it to `LINES` here, add the mapping.

## Master takes

The raw unmastered takes are intermediate artifacts (regenerable for cents);
a durable copy lives outside the repo at `~/vickrey-audio-masters/`. The
shipped, mastered files are the ones in `web3/public/audio/` and are fully
versioned in git.
