# VICKREY jam state (Nov 29, ~10:45am ET — deadline 11:59pm ET tonight)

## LIVE: https://remix.gg/@VoltFalls9831/vickrey-1 — v8 POLISH BUILD
- gameId: 4203f5b0-e08b-4e8f-a729-eedc8dec3c66
- LIVE version: d93141db-7a06-46e2-93a9-69522c824630 (v8: informative tells, Karplus-Strong music, cinematic reveal ceremony + all fairness fixes + audio + voices)
- v9 prepped+APPROVED for trailer publish: 84348a26-3b35-4fed-a420-12245e9fa1d8 (byte-identical code)
- retry loop: /tmp/vkrec/trailer_retry.sh (pid was 91819) attempts v9 launch every 10min; log /tmp/vkrec/trailer_retry.log
- ego-browser taskSpace id 60 ("remix launch vickrey"), page p1 — user's real browser, logged in

## TRAILER v4 (the good one)
- /tmp/vkrec/trailer_v4.mp4 — 28.5s, has the ceremony money shot (wax cracks, paper unfolds "80 DUCATS"), music + sfx, settlement
- staged videoId: 574536a86542a78226221d701158f21d
- edit timeline: title 0.5-3.2 / bidding 4.9-9.9 / tells 10.5-13.2 / tamper 13.2-17.4 / ceremony 18.5-29 / settlement 29-32.4 of raw take record5.mjs
- cloudflare upload: POST -F "file=@..." multipart (NOT raw binary — that 400s)

## TRAILER REVIEW OUTAGE — root cause CONFIRMED Remix-side
- game.viewer.reviewTrailer {gameId, platform, videoUrl} called directly with correct fresh videoUrl returns {"status":"unavailable","reason":"Trailer review is unavailable. Try again."} — the service itself is down (7+ hours since ~3:45am ET)
- correct videoUrl format: https://video.remix-relay.com/{gameId}/trailer-{videoId}.mp4 (returned by finalizeGameplayVideo when status:ready)
- WRONG url returns "The trailer changed. Refresh and review again." — useful diagnostic: service responds, distinguishes wrong-video from down
- ESCAPE HATCH (worked twice): gameAssets.removeStagedGameplayVideo {gameId, platform, videoUrl} — needs BOTH platform and videoUrl — then launch succeeds without trailer. v8 went live this way. Trailer re-staged after.

## PUBLISH PIPELINE (solid)
in page context on remix.gg studio (ego-browser, user's session):
- POST gameVersion.creator.saveUploaded {gameId, code, title} — creates new draft version (or reuses existing draft)
- POST gameVersion.startBuildReview {gameId, versionId, compatibility:["MOBILE","DESKTOP"]}
- poll GET gameVersion.buildReviewStatus?input until APPROVED (~1min). NOTE ego page.evaluate times out at 15s — poll in short separate calls, not in-page loops
- POST gameVersion.creator.launch {versionId} — gates on trailer review IF a trailer is staged
- gameVersion.creator.launchTarget {gameId, versionId} — useful read: hasCode, securityReview, launchedAt
- launch error contradictorily includes unavailable:false — ignore that field, the error string is truth

## V10 PRIMITIVES (in publish pipeline now)
- the candlelit market (tells phase): whisper of posture per rival — 6 ducats; a coin for the clerk — 10 ducats (diverts ONLY the random audit, accusations unaffected; copy honest)
- second appraisal (seal phase) — 4 ducats: honest-path service, firms estimate via averaged independent read
- unsounded lots: 2 of lots 2-7 flagged, appraisal noise 0.26 vs 0.10, opponents 2.2x noise, copy warns
- the dawn ledger: localStorage vickrey-dawn — nights, bestPurse, grudges decay 1/dawn, seed-keyed against double-counting replays; grudges carry into next night (title acknowledgment line, Donna spite etc. via existing memory system); endscreen records
- FIXED BUG: result.auditHappens undefined — audit-transparency line never displayed in live v6-v8; now uses round.auditHappens + diverted copy
- bribe diversion verified deterministically: diverted substitution stands unverified; control voids
- balance: whisper 6, clerk 10, appraisal 4 — spice verbs, none dominant; clerk EV-negative for small subs but insures voiding (by design)

## REMAINING
1. trailer publish when service recovers (retry loop handles; verify /tmp/vkrec/trailer_retry.log)
2. optional: desktop platform trailer (only MOBILE staged; mobile is what judges mostly see)
3. optional: delete empty shell game "vickrey", re-slug
4. optional deeper art: tide/water shader

## KEYS/TOOLS (timeless)
- Venice text+image key in ~/dev/pir8/.env.local (VENICE_API_KEY) — TEXT only ideally (sponsor story = private inference)
- trailer record/edit scripts: /tmp/vkrec/record5.mjs; dev server `npx vite --port 5199` in vickrey-game
- ego-browser skill: `ego-browser skill` for API guide; page.evaluate has 15s limit
- empty shell game "vickrey" (from early git push) still exists — delete later, maybe re-slug
- platform rules: no external links in game code; sdk.ready() needs timeout race standalone; 30s hard cap on trailers

## NOV 30 ~00:40 GMT — CRITICAL PIPELINE FIX (jam entry was pinned to an old build)
- The jam entry carries `jamVersionId`. It was stuck on 837bc41f (Nov 29 03:41Z build) because every later API launch ran startBuildReview WITHOUT `gameJamId`.
- Correct pipeline: saveUploaded {gameId, code, title} -> startBuildReview {gameId, versionId, compatibility:["MOBILE","DESKTOP"], gameJamId:"1c881147-8b84-4233-99e8-713eae204cf9"} -> poll buildReviewStatus {gameId, versionId} -> creator.launch {versionId}.
- Verify after every launch: gameJam.getGames {slug:"venice"} (paginate with cursor) -> our entry's jamVersionId must equal the new version; game.public.byId {id} -> liveVersionId.
- Jam closes 2026-11-30T04:59:00Z. Jam id 1c881147-8b84-4233-99e8-713eae204cf9, slug venice.
- LIVE + JAM ENTRY now: 5aeea5cc-3cb8-4c1e-9cb7-59c0f2c87c0e (P0: lot-1 guaranteed catch, rule + causal lines, real margins, tells fix). Source snapshot /tmp/vk_p0_src, build /tmp/vk_p0_dist.html. Pre-change backup /tmp/vk_backup_001912.
- Listing name is still "VICKREY-1" publicly; "VICKREY" + description are only STAGED. Studio publishes them via gameVersion.launch {versionId, compatibility, description, publishStagedDetails:true, independentIdentityReview:true, trailersFollow:true} after game.viewer.reviewIdentity checks. Do NOT press Update in the Studio UI: its local copy is the v1 skeleton.
- ego-browser taskSpace id 15 ("vickrey remix publish"), page p1.
- 00:53 GMT: P1 LIVE + JAM ENTRY = d5270b4f-331d-4544-85ea-1f5b160ca654 (adds forge-any-envelope: rewrite a rival's bid, frame them, "sealed twice" guard, red-handed penalty). Source snapshot /tmp/vk_p1_src, build /tmp/vk_p1_dist.html. Harness /tmp/vkrec/verify4.mjs (142 checks, 0 failures).
- 00:54 GMT: listing renamed VICKREY-1 -> VICKREY, description + categories (ACTION, PUZZLE, STRATEGY) published via gameVersion.launch {publishStagedDetails:true,...} on the live version (safe to call on an already-live version; all three reviewIdentity checks returned approved).
- Balance sims: /tmp/vk_sim2.mjs (bidding/accusing policies), /tmp/vk_sim3.mjs (forge/frame policies), engine copy /tmp/vk_sim_src.
- 01:05 GMT: P1.1 LIVE + JAM ENTRY = 9672a4b5-c5b1-4262-b472-418ea520db4d (title-how centered, whisper above/near/below, lot-3 whisper hint, clerk-mutter hint on lots 2-3, knife line outranks plain catch line, rival-winner profit labelled THEIR PROFIT/THEY OVERPAID). Snapshot /tmp/vk_p11_src, build /tmp/vk_p11_dist.html.
- 01:11 GMT: new MOBILE trailer published (/tmp/vkrec/vickrey_trailer_v9b.mp4, 27.4s; frame 0 is now the title screen — the platform uses frame 0 as the listing cover, the old cover was an empty baize). 01:13 GMT: first DESKTOP trailer published (/tmp/vkrec/vickrey_trailer_v9_desktop_c.mp4, 1280x720 with side panels).
- Trailer pipeline: gameAssets.createGameplayVideoUpload {gameId, platform} -> curl -F file=@x.mp4 uploadUrl -> gameAssets.finalizeGameplayVideo {gameId, platform, videoId} until ready -> game.viewer.reviewTrailer {gameId, platform, videoUrl, coverUrl, cachedOnly:false} (returns "unavailable" intermittently; retry every 20s) -> gameVersion.launch {versionId: live, compatibility, description, publishStagedDetails:true, independentIdentityReview:true, trailersFollow:true}. Recorders: /tmp/vkrec/trailer9.mjs (mobile), trailer10.mjs (desktop native 1280x720).
- SLUG CHANGED by the rename: public URL is now https://remix.gg/g/vickrey (https://remix.gg/@VoltFalls9831/vickrey redirects there). The old https://remix.gg/@VoltFalls9831/vickrey-1 and /g/vickrey-1 now 404.
- Verified on the real Remix page (01:20 GMT): lot 1 plays end to end in the host iframe (NET +22d). Note the host overlays a click-to-start button, so the very first click on any game page never reaches the game — platform behaviour, not ours.
- Local dist/ = P1.2 build (matches live 8a55a684-8dd5-4db5-a5bb-b9c250e07c7b). To publish again: build, then follow the pipeline above WITH gameJamId; jam closes 04:59 GMT Nov 30.
- Final pass LIVE + JAM ENTRY = 8a55a684-8dd5-4db5-a5bb-b9c250e07c7b (lot-1 reveal plants forge teaser, rotating lot-1 opener across Gobbo/Donna/Count with proper pronouns + localStorage persistence, italic prose posture cues, quotable dawn-story line, wider/touch-safe forge melt window with live MELTING…/RELEASE NOW!/BURNING! button cue).
- Normalized trailers LIVE on CDN: MOBILE `trailer-615a06a627f7de4a7ea00b22818ff1ff.mp4` (mean −19.1 dB / max −0.6 dB, last third −18.3 dB; cover `cover-image-V1SSaUymj1.jpg`), DESKTOP `trailer-fc85d7d1317d370fb8f0a473acfdd396.mp4` (mean −18.6 dB / max −1.1 dB, last third −17.7 dB; cover `cover-image-fEadZgBM2L.jpg`). Note: `game.viewer.reviewTrailer` is a GET query (`?input=...`), not a POST mutation.
- Private GitHub backup: https://github.com/udirobert/vickrey-game (master).
