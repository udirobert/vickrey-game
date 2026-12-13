# The night the objects came alive

*Devlog — The Perfect Seal, December 13, 2026. Written the same night it happened.*

The Perfect Seal is a sealed-bid auction game played at a candlelit Venetian
table. Four objects rotate through the lots: a baroque astrolabe, a mourning
fan of black lace, a reliquary without a saint, a mantel clock crowned with
a lion. Until tonight they were engraved catalogue plates — flat AI-generated
art in the style of an 18th-century auction catalogue. Tonight they became
objects you can turn in your hands.

This is how, with exact numbers.

## The idea

The game's core ritual is inspection: before you bid, you examine the lot.
The fiction already said the right thing — "You listened to the object" is how
the auctioneer praises a careful player. But the player was looking at a picture
of a thing, not the thing. Meshy's image-to-3D offered the missing half:
dimensionalize the *existing* art rather than generate new art, so the
engraving becomes the catalogue plate and the 3D model becomes what you examine.

One sentence of art direction made the whole integration coherent:
**the engraving is the plate; the object is the artifact.**

## The generation

All four objects went through the same pipeline in the Meshy workspace:

1. **Image-to-3D, Meshy 7.5 Flagship, High Detail** — the engraved lot art
   (512×512 PNG) as the only input. 25 credits per object.
2. **Texture pass, Image Input mode with PBR maps** — the same engraving
   re-projected as texture. 10 credits per object.

Total generation cost: 140 credits (one duplicate texture pass by misclick,
+10). The Meshy 7.5 text-in-geometry feature turned out to matter most:
the astrolabe's Roman numerals are *in the mesh*, crisp and correctly placed,
not smeared texture.

Quality surprises, honestly recorded:

- The fan was the fear — a pierced lace lattice is about the hardest input
  image-to-3d can get, thin fretwork in every direction. It came back clean:
  every rib pierced, the cream leaf insets intact, the loop handle solid.
- The reliquary came back as an empty ornate shrine — which is precisely the
  fiction. The lot is literally titled "A Reliquary Without a Saint." The
  tool can't have known that; the input engraving simply reads that way.
- Backs are hallucinated, since the input is a front view. The astrolabe's
  reverse is crackled enamel; the clock's is an engraved plate. In context
  this reads as age, not error — objects in this world are old.

## The compression war

Raw exports are not web objects. Each GLB came down at 46–58MB: ~1.4 million
triangles, 2K-4K PBR texture sets (color, normal, metallic, roughness). Four
of those is 220MB — dead on arrival for a game that must load fast for judges
on hotel wifi.

The target was <600KB per object, proven possible by an earlier experiment.
The pipeline that hit it, in gltf-transform:

```
strip metallic/roughness/normal maps -> flat material factors
  (metalness 0.35, roughness 0.62)
flatten -> weld -> simplify (ratio 0.08, error 0.003) -> dedup -> prune
color texture: webp, 512px, q78
draco compression
```

Final sizes:

| object    | raw    | shipped | ratio |
|-----------|--------|---------|-------|
| astrolabe | 46.0MB | 438KB   | 105x  |
| clock     | 58.7MB | 569KB   | 103x  |
| fan       | 57.0MB | 591KB   | 96x   |
| reliquary | 58.4MB | 527KB   | 111x  |

**220MB -> 2.1MB.** All four together smaller than the JPEG backdrop they sit
in front of.

Decisions that mattered more than they looked:

- **Dropping the PBR factor maps** was the single biggest save. At examination
  size, under the game's candlelight color grade, per-pixel metalness variance
  is invisible — and the filigree doesn't need normal maps because the filigree
  is real geometry. Flat factors lose nothing the eye can catch.
- `resize: [512, 512]` — the correct v4 API. The first pass used `maxWidth`,
  which doesn't exist in gltf-transform v4 and fails *silently*; textures
  stayed at full resolution and nothing shrank. An hour of confusion ended
  by reading the transform source.
- Simplification is error-bound, not ratio-bound: `ratio 0.08` is a target,
  `error 0.003` is what actually bit. Final meshes are ~80-100k triangles —
  indistinguishable from 1.4M at render size, because the detail that survives
  is the detail you can see.

## The integration

`<model-viewer>`, vendored and lazy-loaded. The important choices:

- The viewer library (890KB) code-splits into its own chunk and loads **only
  when a player first inspects a lot**. The main bundle is untouched.
- The draco decoder is vendored into the edge worker — no CDN dependency,
  no third-party requests, works offline-first. Verified in production: the
  wasm loads from the game's own domain.
- The flat engraving never leaves: it is the poster while the model loads,
  the fallback if the file is missing, and the failure state if WebGL is
  absent. The card cannot break; it can only be less magical.
- One CSS filter puts the scan into the painting's world:
  `sepia(0.42) saturate(1.15) brightness(0.94) contrast(1.02)`.
  Neutral-lit 3D scans look sterile next to engraved art; warmed, they read
  as the same object the catalogue plate describes.

The lot art is keyed by name — astrolabe, fan, reliquary, clock — so new lots
dimensionalize by dropping a file into `/models/` with no code change.

## What it cost

- Meshy credits: 150 (of a Pro subscription's monthly allowance)
- Wall time: one night, including a Chrome automatic-downloads permission
  silently eating four copies of the fan (171MB of duplicate GLBs, purged)
- Compression compute: four parallel cloud sandboxes, ~90 seconds each —
  the right answer when the alternative is a laptop glowing hot
- Bundle cost to players who never inspect anything: zero

## What it proves

The proof-of-use story for Meshy is not "we used a sponsor tool." It is that
the game's central ritual — appraisal, the moment a player decides what a
thing is worth — is now tactile. You do not look at a picture of the fan.
You take the fan in your hand, and you turn it, and its ribs catch the
candlelight, and then you write your number.

The objects were always the game. Now they are present.
