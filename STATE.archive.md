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

## REMAINING
1. trailer publish when service recovers (retry loop handles; verify /tmp/vkrec/trailer_retry.log)
2. optional: desktop platform trailer (only MOBILE staged; mobile is what judges mostly see)
3. optional: delete empty shell game "vickrey", re-slug
4. optional deeper art: tide/water shader


## LIVE: https://remix.gg/@VoltFalls9831/vickrey-1 (v1 skeleton, approved+launched)
- gameId: 4203f5b0-e08b-4e8f-a729-eedc8dec3c66
- versionId: 6fc273f1-d0cf-4ec3-8920-16507f4a2a0f
- studio: https://remix.gg/@VoltFalls9831/vickrey-1@dev
- empty shell game "vickrey" (from git push) still exists — delete later, then maybe re-slug

## REPUBLISH PIPELINE (solved — use ego-browser, user's session)
in page context on remix.gg:
- POST /api/trpc/gameVersion.creator.writeDraftCode?batch=1 body {"0":{"json":{versionId, code}}} — code = whole single-file HTML (npm run build; vite-singlefile output dist/index.html; SDK tag already in head)
- POST gameVersion.startBuildReview {gameId, versionId, compatibility:["MOBILE","DESKTOP"]}
- poll GET gameVersion.buildReviewStatus?input={"0":{"json":{versionId}}} until APPROVED
- POST gameVersion.creator.launch {versionId}
- RULES learned: no external links in game code. sdk.ready() needs timeout race standalone.
- ego-browser: taskSpace("remix launch vickrey"), page p2. skill: `ego-browser skill` for API.

## KEYS/TOOLS
- Venice text+image key in ~/dev/pir8/.env.local (VENICE_API_KEY) — use sparingly, TEXT only ideally (sponsor story = private inference for opponent personalities)
- Krea/Recraft MCP connected for images — prefer for art
- trailer v1: /tmp/vkrec/trailer_mobile.mp4 (35s, re-record after art pass; record script /tmp/vkrec/record.mjs — dev server `npx vite --port 5199` in vickrey-game)
- Remix has NO manual trailer upload in web studio — AI trailer is credit-gated (0 credits)

## REMAINING
1. v5 launch pending — retry loop /tmp/trailer_retry.sh launches ce99bcd1 every 7min when Remix trailer-review service recovers (check /tmp/trailer_retry.log)
2. playtester feedback iteration
3. optional deep art: 3D paper-unfold reveal, tide/water shader
4. optional: desktop trailer, Venice-generated banter expansion

## V5 STAGED (not yet live)
- audio pass: src/audio.js — fully synthesized WebAudio soundscape (ambient brown-noise room, candle crackle, wax stamp, envelope drop, paper rustles, coin clinks, crack snap, chimes, drums, win/lose stingers, title bell, tension swell, gasp). zero asset bytes. unlocks on first pointerdown; sdk.onToggleMute wired.
- voices of the masks: VOICE reactions in content.js, rendered in reveal/settle log lines
- trailer v3 WITH AUDIO at /tmp/vkrec/trailer_v3.mp4 (29s, h264+aac) — staged as videoId d7eeac52571b1f3d7ce2f215e777406a. audio captured via window.__audioTap() MediaRecorder hook in audio.js
- skeleton HUD label removed

## DONE
- v2 art pass LIVE (painted room, portraits, lion, wax). versionId aeb015c7-1279-43c8-a955-6252faad1ae6
- JAM ENTERED: VICKREY-1 appears in Venice Game Jam entries (v3 launch 837bc41f-73b0-4ce7-98f7-4beea7a72af1, same code)
- trailer 29s uploaded+finalized videoId ef85cd449246936bff472adeabb56c4a (30s hard limit!)
- trailer upload pipeline: gameAssets.createGameplayVideoUpload → POST file to cloudflarestream uploadUrl → finalizeGameplayVideo
- new-version pipeline: saveUploaded {gameId, code, title} → startBuildReview → poll → creator.launch. NOTE: launched versions immutable (writeDraftCode returns written:false); client-side eval timeouts still execute server-side — don't double-fire startBuildReview or it SUPERSEDES
