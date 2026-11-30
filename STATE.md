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
