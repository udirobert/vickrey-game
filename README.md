# VICKREY

**A masquerade of sealed bids — and a game about what can be proven.**

> This project is not audited, endorsed or operated by Zama. Use at your own risk.

Live Remix game: https://remix.gg/g/vickrey

VICKREY is a tactile hidden-information auction game. Players appraise secret
cargo, seal bids in wax, read the room, decide whether to cheat or accuse, and
settle each lot under the second-price rule. The commitment scheme is real:
envelopes are SHA-256 commitments, and verification only happens when the social
layer chooses to check.

## Docs

- [`VISION.md`](./VISION.md) — the project's north star, design pillars, and
  opportunity lens. Read this before changing direction or adding chain/AI/
  multiplayer features.
- [`ZAMA-SEASON-5.md`](./ZAMA-SEASON-5.md) — additive Zama FHEVM design,
  go/no-go risks, and the proposed Perfect Seal table.
- [`STATE.md`](./STATE.md) — operational publish state and Remix/Venice jam
  notes.
- [`remix-docs.txt`](./remix-docs.txt) — vendored Remix platform reference.

## Local development

```bash
npm install
npm run dev
npm run build
```

The build is a single-file Remix-compatible HTML document. Keep the Remix
artifact self-contained; wallet/FHE work belongs in the separate additive web3
edition described in [`ZAMA-SEASON-5.md`](./ZAMA-SEASON-5.md).

## Perfect Seal web3 edition

The additive Zama/FHEVM edition lives under `web3/` and builds through
`vite.web3.config.js`; the root Remix single-file build is deliberately
separate and unchanged.

```bash
npm run dev:web3       # local web3 shell on :5199
npm run build:web3     # static build in dist-web3/
npm run preview:web3   # preview on :4199
npm run deploy:web3    # build + deploy to Cloudflare Workers Static Assets
```

Live Perfect Seal demo: https://vickrey-perfect-seal.snapflip.workers.dev/

The public deployment is configured by [`wrangler.jsonc`](./wrangler.jsonc) and
serves the COOP/COEP isolation headers from [`web3/public/_headers`](./web3/public/_headers).
Cloudflare parses that file rather than serving it as a public asset.

The approved web3 direction is **The Perfect Seal Table**: a fixed, full-viewport
object-led auction stage rather than a compact landing/dashboard. Opponents sit
around a candlelit table, chair 04 is a physical empty seat, encrypted bids are
sealed paper/cipher objects, and a contextual bottom dock carries the current
verb. A clerk-style evidence ledger exposes ciphertext metadata and fills only
two public facts after settlement: winner and second price. The visual system
uses parchment, oxblood wax, deep baize, candle gold, and sparse Zama-yellow
proof accents. The current implementation uses generated table art in
[`art/perfect-seal-table.jpg`](./art/perfect-seal-table.jpg), a side evidence
ledger on wide desktop, and a bottom-sheet ledger on narrow screens.

The signing flow separates local encryption from chain consent. `Press the seal`
prepares an unsigned cipher envelope first; only a second explicit action submits
the Sepolia transaction. The receipt states that the plaintext bid is never
calldata, no ducats move, gas is required, and the seal is irreversible. A
walletless practice table uses the same Vickrey loop with paper seals and then
opens every envelope, making the contrast with FHE settlement experiential:
at the Perfect Seal table only winner and second price become public.

The current **First Seal** onboarding layer stages that practice round as a
miniature drama rather than a tutorial overlay. The three opponents are introduced
through visible behavior and short voice lines; the clerk states the rule in plain
language; paper verdicts explain the highest bid, the price-setting runner-up,
what the winner pays, and what the player's number did; and the characters react
to the outcome. After one completed practice round the extra scaffolding recedes,
while the compact rule remains available in the dock. Live Perfect Seal verdicts
remain deliberately narrower than practice verdicts: the public decrypt exposes
only winner and second price, never the hidden losing bids.

The **Auctioneer's Lens** product pass turns that staging into a focal object
system. The table camera gently concentrates on one meaningful object at a time —
the empty chair, a sealed envelope, the verdict, or the proof ledger — while the
bottom sheet remains stable and readable. Opponents and lots are inspectable as
physical cards rather than tiny permanent annotations. Practice is now a
three-lot commissioned evening: a patron states what they will pay, the player
bids against that private valuation, and the verdict leads with price,
commission, profit/loss, and purse before the optional causal breakdown. This
makes overpaying visibly different from merely winning. Generated engraved lot
art lives in [`art/lots/`](./art/lots/) and is used as catalogue evidence for
the astrolabe, mourning fan, reliquary, and clock.

The **Directed Table** pass turns the Lens into an editorial system: one decision,
one dominant object, one primary action per moment. The illustrated lot is the
star of its composition, the lion backdrop is scenery, gameplay text is never
dimmed, typography has hard floors, and verdicts lead with the player's
profit/loss rather than the auction's accounting. The sealing choreography is
visually honest about the cryptography: paper practice folds the written number
into an envelope and later breaks every wax seal in cascade, while the Perfect
Seal scrambles digits into cipher glyphs as encryption actually runs, presses
wax only at the real signing moment, flies to the table only after confirmation,
and cracks open only the winner's envelope — losing ciphertexts never open.
Practice is a three-commission evening with a difficulty arc (a soft opening
round that can teach a profit, then Donna Superba punishing greed in the close)
and ends in an evening close: purse tally, best and worst bids, the patrons'
verdict, and the funnel into onchain play.

The settlement contract is
[`contracts/VickreyZamaAuction.sol`](./contracts/VickreyZamaAuction.sol), with
Hardhat/FHEVM mock-coprocessor tests in
[`test/contracts/VickreyZamaAuction.test.js`](./test/contracts/VickreyZamaAuction.test.js).

```bash
npm run compile
npm test
```

Ethereum Sepolia deployment and demo-lot metadata live in
[`deployments/sepolia.json`](./deployments/sepolia.json):

- contract: `0xe004c7b0FbF1BA584Ab5Dee625CaC798416c4d3b`
- deployment tx: `0x0df3584d5d83f437b59f7a5aadf3397d89ea1d96ecf92b7613a22c4745edabf6`
- five demo lots are pre-seeded with three encrypted house bids and one open
  player seat; lot 0 has already been used for the end-to-end settlement test,
  leaving lots 1–4 open for judges/demo playback.

Deployment/seeding commands (require `PRIVATE_KEY` and optionally
`SEPOLIA_RPC_URL` in the environment; never commit them):

```bash
npm run deploy:sepolia
DEMO_LOT_COUNT=3 npm run seed:sepolia
```

The browser relayer path has been proven end to end on Sepolia: encrypted bid
submission, permissionless FHE settlement, public winner/second-price
decryption, and ACL-controlled user decryption of the player's own bid. The
Cloudflare-hosted build was additionally browser-verified for cross-origin
isolation, TFHE/KMS WASM initialization, fresh ciphertext encryption, and
public decryption of the settled lot-0 outputs (`winnerIndex=1`,
`secondPrice=72`).
