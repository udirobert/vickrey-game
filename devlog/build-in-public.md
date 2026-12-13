# Build-in-public — Z-Axis Awards ledger (The Perfect Seal)

The Z-Axis Awards pay for videos about the entry — but only videos that are
**tagged, disclosed, registered, and left standing until 31 Jan 2027**.
Same mechanism as miseenmosh; the gate below mirrors that playbook.

## CRITICAL: the slots are shared

**10 videos per entrant, not per entry** — if miseenmosh also enters Z-Axis
under the same account, both projects draw from the same ten slots and the
same $50,000 cap. Allocation is the owner's call. Current suggestion: the
strongest clips win slots regardless of project; vickrey's objects are
unusually photogenic.

## The economics (rules as written)

- Approval reward: **$40 per approved video** — guaranteed money for thin
  effort, pool is $150K **reviewed in order received** (early = real).
- View tiers REPLACE the approval reward (highest only): 2k→$60, 10k→$75,
  50k→$150, 100k→$250, 250k→$700, 500k→$1,250, 1M→$2,000, 5M→$5,000.
- Views counted **31 Jan 2027** — a post registered mid-December accrues
  for six more weeks. Late posts pay less for the same content.
- No paid boosting — voids views. Meshy/Partner promotion is fine.

## The gate (a post is not posted until all six are true)

- [ ] **It features the entry** — the game on screen. Turntables alone don't
      qualify; the hero video passes because the in-game inspect ritual
      opens and closes it.
- [ ] **Platform eligible:** Instagram, TikTok, YouTube, X, or Facebook,
      from an account we own.
- [ ] **Copy carries three things:** `#ZAxisAwards`, the entry/event link
      (from the submission page once the entry exists), and `#ad`.
      No disclosure = ineligible, not underpaid.
- [ ] **Registered** — pasted into the entry's Build in Public step, URL
      recorded in the ledger below.
- [ ] **Portable master** — clip lives in `devlog/media/`, copy below,
      cross-posting possible without re-editing.
- [ ] **Public until 31 Jan 2027**, unedited. Then it can come down.

## Post drafts

### post-01 — the hero video (READY — `media/hero-video.mp4`, 35s, 1080×1080)

**Posted copy** (final, both platforms — no entry link needed in copy;
posts link to the entry automatically at registration):

```
every lot in our auction game was a flat engraving — until tonight.
image-to-3d in @MeshyAI, compressed 105x — and now you hold the object
in your hands before you bid.
play: vickrey-perfect-seal.snapflip.workers.dev
#ZAxisAwards #ad
```

Notes: music is the game's own ElevenLabs-generated ambient bed — cleared
(AI-generated, owned). Narration is the clerk's own ElevenLabs voice.
TikTok additionally carries the platform's branded-content disclosure
(toggled on, "Branded content" selected) and the AI-generated-content label —
the rules accept `#ad` OR the platform label; we carry both.
Final video: `media/hero40-narrated.mp4` — 42.6s (the 35s first cut was
below the 40s registration floor — caught from the miseenmosh post-mortem).

### post-02 — the compression war (draft — needs assembly)

The 105x story for the builder audience: raw GLB sizes vs final, the silent
`maxWidth` failure, the error-bound simplify. Frames exist (`tt-*.mp4`),
needs text overlay timing — assemble after post-01 is out.

### post-03 — the fan closeup (draft)

The pierced-lattice shot is the single most impressive artifact — lace is
the hardest input class for image-to-3d. One looping clip, minimal copy.

## Ledger

| post | platform | url | registered | status |
|------|----------|-----|------------|--------|
| 01   | YouTube  | https://youtu.be/hZoM01kuKEw | no — entry not yet submitted | PUBLIC, narrated, disclosed in desc |
| 01   | TikTok   | https://www.tiktok.com/@papajimjam/video/7718670298165546246 | no — entry not yet submitted | PUBLIC, branded-content + AIGC labels on |

## Chroma cross-use

The same assets serve the Chroma tool-proof requirement (lighter: "brief
explanation, screenshot, or estimated percentage"). The devlog at
`devlog/2026-12-13-dimensional-lots.md` is the written proof; tag Meshy in
the Chroma submission form and attach the devlog excerpt + workspace
screenshot (`media/ws-fan.png`).

## Operational discoveries (13 Dec, entry `01a26de2-3790-70e5-ac98-bfc33a6ef9db`)

- Gaming track is **VIDEO REQUIRED** — YouTube/Bilibili only, validated
  server-side at `/meshyd-api/web/v1/zaxis/videos/validate`.
- **Brand-new YouTube videos fail validation for hours** (`video_not_found`)
  even when oEmbed/embed/thumbnails all resolve externally. The miseenmosh
  control video (3 days old) validated instantly — it's YouTube Data API
  indexing lag, not the entry. Plan uploads a day ahead, or accept the wait.
- YouTube upload wizard hard-requires the made-for-kids answer before Next
  enables; a botched wizard leaves a draft that must be resumed via
  "Edit draft". Visibility is changeable post-publish from the video edit
  page (Unlisted → Public is instant).
- TikTok web upload: caption is Draft.js — clear the auto-inserted filename
  first. The @mention MUST be picked from the autocomplete to be a real tag.
  "Disclose post content" expands a mandatory Your-brand/Branded-content
  choice; posting silently no-ops until it's answered.
- The Z-Axis entry form survives reload (draft is server-side) — when the
  SPA state gets weird, reload the `?entry=` URL.
