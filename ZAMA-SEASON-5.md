# Zama Season 5 — Additive Sealed-Bid Auction Design

Date assessed: 2026-12-10

Program deadline: 2026-12-14 23:59 AOE

Read [`VISION.md`](./VISION.md) first. The aligned framing for this bounty is
**The Perfect Seal**: an additive chapter about how the room changes when the
seal cannot be forged.

## Decision frame

Vickrey is the strongest **conceptual** fit among the local game projects for
Zama's Confidential Gaming bounty: sealed-bid auctions are a canonical example
of a game that cannot be played honestly on a fully transparent chain. Hidden
bids, hidden valuations, tamper detection, accusations, and verifiable
settlement are already the heart of the design.

It is also the highest-risk candidate. The current game is a polished local,
deterministic browser game. It does not yet have Solidity contracts, wallet
flow, multiplayer state, or a deployed web3 demo. The product constraint is
**additive, not a port**:

- Keep the existing Remix/browser game exactly as the playable narrative game.
- Keep the local commit-reveal logic and single-player opponent simulation.
- Add a separate Zama FHEVM **Perfect Seal** table beside it.
- Do not rewrite the game around a contract or make the core Remix build depend
  on a wallet.

That constraint preserves the game, but it does not remove the cryptographic
and product complexity of a sealed-bid second-price auction. The opportunity is
aligned only if it expands the project's vision of secrets, evidence, and
verification; a chain settlement layer bolted onto the existing game would not
be sufficient.

## Why the fit is real

A transparent auction contract leaks the exact thing players must hide:

- Public bids can be copied, front-run, or shaded with perfect information.
- Public valuations remove the uncertainty that makes bidding interesting.
- Commit-reveal can hide values temporarily, but introduces reveal griefing,
  timing games, and non-reveal edge cases.
- FHE can keep bids encrypted while still calculating the winner and the
  second price.

The strongest FHE pitch is not merely “encrypt the bids.” It is:

> The auction can be settled without any participant revealing their bid in
> plaintext during play, without a reveal transaction, and without trusting a
> server to compute the winner.

That is meaningfully different from the current local commit-reveal primitive.

## The central design tension

The current game's fun is not only hidden bidding. It is the social layer
around imperfect paper seals:

- envelopes can be substituted;
- cracks in the wax are evidence;
- accusations decide what gets verified;
- unaudited substitutions can stand;
- rivals remember grudges across nights.

A correct FHE sealed-bid contract removes the exact tampering surface that
makes the current game dramatic. Nobody can rewrite an encrypted bid after it
is accepted by the contract. This is good settlement engineering, but it can
make the game less interesting if treated as a direct replacement.

Therefore the Zama mode should not pretend to be the same game with better
cryptography. It should be a distinct additive table:

- **Paper table / existing game:** local narrative, forgery, accusations,
  imperfect verification, social memory.
- **Zama table / new mode:** perfect cryptographic sealing, hidden bids,
  no tampering, strategy concentrated in valuation reading and bid shading.

The contrast is the design opportunity: the paper table is about cheating and
detection; the Zama table is about what changes when cheating is impossible.
That contrast should be explicit in the pitch and in character behavior:

- Il Gobbo loses the advantage everyone suspected him of having.
- Count Veridio finally plays in a room whose rules match his ethics.
- Donna Superba still overbids; cryptography cannot cure vanity.

This makes the bounty additive to the project vision rather than a detour from
it. The game is not becoming “an auction with a chain integration.” It is
becoming a comparison of verification regimes and the behavior they produce.

## Minimum credible Zama slice

Do not attempt to reproduce the full campaign onchain. The minimum credible
slice is one sealed lot:

1. A lot is displayed with public flavor and noisy appraisal information.
2. A fixed small number of players submit encrypted bids.
3. The contract computes the encrypted ranking.
4. After the bidding close, the winner result and second-price payment become
   publicly decryptable.
5. Losing bids remain ciphertexts except insofar as the second price itself
   reveals the value of the second-highest bid.

A practical fixed size is four bids because the existing game has four actors:
the player plus Count, Braggart, and Gobbo. For a real multiplayer version all
four could be wallets; for a demo, some seats may be pre-seeded bot/house bids.
If bot bids are used, disclose that the operator knows those plaintext bids —
FHE does not remove the knowledge of the party who encrypted them.

## Contract shape

Implemented Day-1 proof of concept:
[`contracts/VickreyZamaAuction.sol`](./contracts/VickreyZamaAuction.sol).

```solidity
contract VickreyZamaAuction is ZamaEthereumConfig {
    function createLot(
        bytes32 lotCommitment,
        uint64 closeTime,
        address[4] calldata seats
    ) external returns (uint256 lotId);

    function submitBid(
        uint256 lotId,
        externalEuint32 encryptedBid,
        bytes calldata inputProof
    ) external;

    function closeAndReveal(uint256 lotId) external;
}
```

Implemented FHE construction:

- Import each bid with `FHE.fromExternal`.
- Allow lots to be created with open seats (`address(0)`). The first otherwise
  unassigned bidder claims the lowest remaining open seat when submitting.
  This lets a demo pre-seed three house seats without knowing the judge/player
  wallet in advance; in the seeded demo the open player chair is deliberately
  seat 3, so the walk-in player does not receive the earliest-seat tie edge.
- Use native encrypted `FHE.min` / `FHE.max` in a tournament-style top-two
  circuit rather than sorting all four bids:
  - first-round winners and losers are compared pairwise;
  - highest is the maximum of the first-round winners;
  - second price is the maximum of the other finalist and the best
    first-round loser.
- Use encrypted equality plus `FHE.select` to choose the winner seat without
  plaintext branching.
- Tie rule: **earliest participating seat index wins**. This is deliberately
  public and deterministic. For the pre-seeded demo, house seats occupy indices
  0–2 and the player claims index 3, so the tie rule does not reward the player
  merely for arriving. Missing seats contribute zero to the reserve price but
  cannot win a zero-value tie.
- Settlement is permissionless. If all four seats have bid, settlement may
  occur before `closeTime` because no further inputs are possible. After
  `closeTime`, missing seats are treated as zero bids, so a non-participant
  cannot grief settlement by simply refusing to reveal/submit. A lot with no
  bids at all cannot settle.
- Make only two outputs publicly decryptable:
  - `winnerIndexCipher` (`euint8`); the client maps this public index through
    the lot's public seat list to identify the winner;
  - `secondPriceCipher` (`euint32`).
- Keep every individual bid ciphertext private to its bidder. The winning bid
  itself is not publicly decryptable; the second-price output is the only
  intended value leak.

This is substantially harder than WhoWare's encrypted equality check, but the
first implementation does not need a general sorting network. The fixed size
of four allows a small tournament circuit with much lower homomorphic cost.

## Day-1 spike result — GREEN

Status as of 2026-12-10 10:24 UTC: **the cryptographic gate passed locally.**

Evidence:

- `npm test` runs the Hardhat/FHEVM mock-coprocessor suite in
  [`test/contracts/VickreyZamaAuction.test.js`](./test/contracts/VickreyZamaAuction.test.js).
- Current result: **19 passing**.
- Coverage includes:
  - all 24 distinct-bid permutations of four ranked amounts;
  - winner selection and second-price calculation;
  - earliest-seat deterministic ties, including all-equal bids;
  - user decryption of one's own bid and rejection of another bidder's read;
  - rejection of public decryption for winning and losing bid ciphertexts;
  - public decryption of only the winner-seat and second-price outputs;
  - close-time, duplicate-seat, duplicate-bid, no-open-seat, no-bid, and
    missing-bid lifecycle behavior, including the rule that missing zero-value
    seats cannot win a tie;
  - claiming the lowest open seat during bid submission and settling correctly
    when that claimed player seat wins.
- Measured settlement cost in the mock environment for the reference vector
  `[17, 42, 31, 9]`:
  - total HCU: **2,010,160** versus the current 20,000,000 transaction limit;
  - maximum sequential HCU depth: **666,000** versus the current 5,000,000
    depth limit;
  - mock EVM gas: **445,010**.

This was a strong go signal for the fixed four-seat settlement primitive. The
remaining Day-2 product path has since been proven on Sepolia; see the next
section.

## Day-2 deployment and browser result — GREEN

Status as of 2026-12-10 11:20 UTC: **the Sepolia contract path and browser
relayer loop are proven end to end.** The evidence below is a real Sepolia loop
run through the browser shell, not a mock-only claim.

Implemented and deployed:

- Contract: `0xe004c7b0FbF1BA584Ab5Dee625CaC798416c4d3b` on Ethereum Sepolia.
- Deployment transaction:
  `0x0df3584d5d83f437b59f7a5aadf3397d89ea1d96ecf92b7613a22c4745edabf6`.
- Tooling: `scripts/deploy-sepolia.js` and `scripts/seed-demo-lots.js`.
- Deployment/demo metadata: `deployments/sepolia.json`.
- Web3 shell: `web3/` built by `vite.web3.config.js`, deliberately separate
  from the root Remix single-file artifact.
- Five demo lots are seeded with three encrypted house bids and one open seat.
  Lot 0 was consumed by verification; lots 1–4 remain open for judge/demo use.
  House plaintext bids are random inside character ranges at runtime and are
  not printed or persisted; the operator still transiently controls that
  plaintext during seeding, which the demo should disclose.

Observed end-to-end lot 0:

1. A browser wallet claimed open seat 3 and submitted encrypted bid `72d`.
2. Player bid transaction:
   `0xfc56c319f4a04c7ab0bbbe19d4feff5b5ef7805caa1660e942747b7d19f478b3`.
3. The browser displayed the ciphertext handle/proof rather than plaintext
   calldata.
4. Permissionless settlement transaction:
   `0x59bc3cde2a567b218255b1556b0a24ad39a8a8b9eb78db2d61e78f31b5ca0582`.
5. Public decryption through the relayer returned winner **Donna Superba**
   and second price **72d**.
6. ACL-controlled user decryption returned the player's own bid **72d**.
7. Winning/losing individual bid ciphertexts were not made publicly
   decryptable. The second price itself is an intended Vickrey leak.

Implementation notes from the browser proof:

- The web3 shell dynamically imports `@zama-fhe/relayer-sdk/web`, keeping the
  WASM/worker payload out of the initial application chunk.
- COOP/COEP headers are required for cross-origin isolation and fast threaded
  WASM. `vite.web3.config.js` sets them for dev/preview; any production static
  host must preserve equivalent headers.
- `@zama-fhe/relayer-sdk@0.4.1` expects numeric `startTimestamp` and
  `durationDays` in `createEIP712`/`userDecrypt`; string timestamps typecheck
  poorly despite older examples.
- `publicDecrypt()` returns `{ clearValues, ... }` in this SDK version. Read
  values from `clearValues[handle]`, not directly from the top-level result.
- The temporary local test-wallet harness used for browser QA was deleted and
  its localStorage key cleared. No private keys belong in the repo.

Open limitations:

- The demo proves one human player against pre-seeded house ciphertexts; it
  does not yet provide a multi-player lobby or live opponent service.
- Re-seeding lots updates `deployments/sepolia.json`, which is bundled into the
  static shell; rebuild/redeploy the frontend after reseeding.

## Public hosting result — GREEN on Cloudflare Workers Static Assets

Live demo: <https://vickrey-perfect-seal.snapflip.workers.dev/>

Deployment is reproducible through:

```bash
npm run deploy:web3
```

The command builds `dist-web3/` and runs `wrangler deploy --config
wrangler.jsonc`. `web3/public/_headers` is copied into the build and parsed by
Cloudflare, providing:

```text
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Verified on 2026-12-10:

- root and SPA fallback return 200 with both isolation headers;
- hashed WASM assets return `application/wasm` and immutable cache headers;
- walletless public page renders the first open demo lot;
- browser `crossOriginIsolated === true`;
- `@zama-fhe/relayer-sdk/web` initializes successfully from the deployed host;
- fresh encrypted-input creation succeeds in the public browser context;
- public decryption through the public page returns settled lot-0 winner index
  `1` and second price `72` — matching the earlier Donna/72d result.

The remaining wallet caveat is narrower than before: the complete transaction
flow was proven locally with a temporary harness, and the deployed host proves
WASM/relayer/public-decryption operation, but one manual real-wallet extension
pass is still prudent before recording.

## Compact game-design pass — DEPLOYED GREEN

The first web3 shell was technically correct but behaved too much like an
explanatory landing page. A pass over the gameplay notes in `~/Dev/games` —
especially the Bellwake/Counterweight Ferry/Coin Skim playtest lessons and the
five-minute-judge jam research — produced a stricter interface rule: **the
sealed auction table is the judged object; exposition must yield to the next
decision**.

Applied consequences:

- the full prologue appears only before connection and compresses to one rule
  strip after the wallet is seated;
- the one-line rule is the paper-table analog: “Highest bid wins; pays
  second-highest. No seal can be cracked.”;
- the first screen leads with the lot, appraisal, ciphertext count, four seats,
  and the contextual action rather than contrast essays or numbered tutorials;
- character text now carries decision-relevant public tells, while exact bids
  remain ciphertexts;
- cipher handles, proof size, and the action log are evidence available through
  compact disclosures rather than permanent explanatory blocks;
- public reveal is presented as a two-fact receipt, and the winner is tagged on
  the seat card itself;
- the disconnected table is labeled as a seed snapshot rather than live chair
  state, while wallet and bid-validation failures appear inline at the point of
  action.

Measured results on 2026-12-10:

- 1280×633 disconnected public shell: `pageHeight=633`, four seat cards, no
  horizontal overflow, `crossOriginIsolated=true` (pre-pass audit was
  `pageHeight=1105`);
- mocked connected can-bid desktop state: encrypted-bid CTA visible at
  y=534–571 in the first viewport;
- 390×844 disconnected shell: `pageHeight=844`, flow strip visible, no
  horizontal overflow;
- mocked connected can-bid phone state: encrypted-bid CTA visible at
  y=748–785;
- regression: `npm test` 19 passing, `npm run build` green, `npm run build:web3`
  green;
- redeployed as Cloudflare version `ab6e0828-9e9f-428c-b585-74012bf6da97` and
  re-verified headers, WASM content type, relayer initialization, fresh
  encrypted-input creation, and lot-0 public decryption (`winnerIndex=1`,
  `secondPrice=72`).

## Perfect Seal Table direction — APPROVED

Research on 2026-12-10 against Codrops interaction studies, the original
Vickrey tabletop, and diegetic game-interface references produced a firm UX
conclusion: the compact shell was still a compressed web page. The next edition
must become a fixed object-led game stage.

Approved direction: **The Perfect Seal Table**.

Design grammar:

- The candlelit auction table owns the full viewport; the app is not a centered
  document-flow dashboard.
- Opponents occupy positions around the table as masks/figures; they are not a
  seat-card grid.
- Chair 04 is a physical empty place until the wallet/player takes it.
- Encrypted bids are sealed paper/cipher objects on the table; absence and
  commitment are spatial states, not rows of truncated hashes.
- A contextual bottom dock carries the player's current verb: take chair 04,
  write/seal one number, wait for the table, or reveal the two public facts.
- A narrow clerk-style evidence ledger holds seat state, ciphertext metadata,
  and two ruled blanks — `WINNER` and `SECOND PRICE` — that fill only after
  public decryption. On mobile it becomes a bottom sheet.
- Cipher material may behave like scrambled encrypted text, but it must never
  imply hidden bids are readable. Public decryption resolves only the winner
  and second price; losing bids remain sealed.
- Motion is tactile and restrained: paper, wax, envelopes, stamps, and ledger
  lines. No generic modal flow, no vertical card stack, no large landing hero.

Primary implementation references:

- Codrops `CinemaSeatPreview` (MIT): full-viewport scene + contextual dock +
  auxiliary panel/mobile-sheet architecture. Adapt the layout grammar, not the
  cinema or its media.
- Codrops `SeatPreview`: proves a spatial room can be lightweight DOM/CSS 3D;
  no WebGL is needed for four auction chairs.
- Codrops `AnimatedCodeBackground` variation 03 (MIT): encrypted glyphs resolve
  selectively. Adapt the concept only for legitimate public outputs/proof
  metadata.
- `NaturalLanguageForm`, `ButtonComponentMorph`, `Baraja`, `ElastiStack`, and
  paper-flip studies: sentence-like commitment input, object continuity,
  envelope spread, tactile dragging, and ledger unfolding as concepts. Do not
  copy restrictive old-demo code or assets wholesale.

Viewport doctrine:

- `100dvh` fixed stage, document scroll locked during the core loop.
- Desktop: full-scene table, right ledger overlay/side object, bottom dock.
- Mobile: scene remains primary; proof/ledger is a bottom sheet; dock respects
  safe-area insets.
- Interactive objects remain real buttons/inputs with labels, focus states, and
  keyboard access; reduced motion uses crossfades rather than camera flight.

Palette rule: parchment, oxblood wax, deep green baize, candle gold, and a
sparse Zama-yellow `#FFD209` accent reserved for cryptographic truth/proof.
Avoid generic blue/purple web3 gradients.

## First Seal onboarding — DEPLOYED GREEN

User testing after the Perfect Seal Table deployment produced a precise product
signal: the scene looked compelling, but new players still did not understand
what they were trying to do, who the opponents were, or why the chain version
mattered. Onboarding research pointed away from a larger manual and toward a
staged first round: character introduction through behavior, safe practice,
causal feedback, and progressive disclosure of proof.

Implemented on 2026-12-12:

- the first action is framed in player language: write one secret number;
  highest seal wins; the winner pays the runner-up;
- Count Veridio, Donna Superba, and Il Gobbo appear through behavioral slips
  and very short voice lines before the player commits;
- the paper table is explicitly a room where the clerk can open every envelope,
  seeding the contrast before practice rather than only explaining it afterward;
- practice verdicts are causal clerk readings: highest bid, price-setting
  runner-up, amount paid, and what the player's number did;
- outcome-specific reactions make the characters teach the auction: Donna can
  applaud glorious overbidding while the Count reminds her that glory receives
  an invoice;
- live Perfect Seal verdicts remain narrower and cryptographically honest:
  public decryption reveals only winner and second price, so the interface does
  not pretend to know hidden losing bids;
- signing remains split into local cipher preparation and a separate explicit
  Sepolia transaction, with the clerk reading what the cipher does and does not
  contain before the wallet prompt;
- first-round scaffolding recedes after a completed practice round, while the
  compact rule remains retrievable in the dock.

Verification: contract regression `npm test` remained 19 passing; the Remix
artifact and web3 build remained green; the walletless practice loop completed
on the public deployment at desktop and mobile sizes; axe-core reported zero
violations; and the deployed relayer path again produced a fresh encrypted input
plus settled lot-0 public decryption (`winnerIndex=1`, `secondPrice=72`).
Cloudflare version: `76c8a7ca-fae4-4187-8795-231a2210d8ff`.

## Auctioneer's Lens and commissioned evening — DEPLOYED GREEN

Post-launch feedback on readability, mobile optimisation, UI/UX, and product
design exposed a deeper issue than font size alone: the first interface taught
the procedure but did not make bidding strategically meaningful. A player could
enter an absurdly high number, win, and receive no clear signal that overpaying
was a loss. Mobile technically fit because everything compressed into the fixed
stage, but compression is not mobile-first composition.

The 2026-12-12 product pass therefore added two mutually reinforcing ideas:

1. **Commissioned bids.** Practice is now a three-lot evening in which a patron
   states a private valuation (`will pay Xd`). Profit is visibly
   `commission − price`, so the player has a reason to choose a number and a
   way to evaluate the result.
2. **The Auctioneer's Lens.** The interface has one focal object at a time:
   commission/lot, empty chair, envelope, verdict, or proof. CSS transform and
   opacity motion direct attention while the bottom sheet remains stable and
   readable. Opponents and lots can be inspected as physical detail cards
   instead of forcing all context into tiny permanent labels.

Concrete results:

- verdicts lead with outcome, price, commission, profit/loss, and purse before
  progressive causal detail;
- `YOU WON — BUT OVERPAID` is visually and verbally distinct from profitable
  victory;
- lot cards use consistent generated engraved artwork for the astrolabe,
  mourning fan, reliquary, and clock;
- opponent focus cards explain behavior one character at a time;
- first-time evidence is available but no longer co-primary with play;
- mobile uses smaller zoom values, larger type, denser but intentional bottom
  sheets, and exact-fit layouts rather than document scrolling;
- reduced-motion mode avoids camera travel;
- the cryptographic boundary remains unchanged: practice paper exposes all
  bids, while Perfect Seal public reveal still exposes only winner and second
  price.

Verification after the pass: Hardhat/FHEVM tests remain **19 passing**, the
Remix artifact remains a separate green ~205.52 kB single-file build, the web3
build is green, axe-core reports zero violations across entry/inspect/verdict/
ledger states, and the deployed Cloudflare page again proved cross-origin
isolation, fresh relayer encryption, and lot-0 public decryption
(`winnerIndex=1`, `secondPrice=72`). Cloudflare version:
`6272e030-e0d2-4ae3-9512-c6c2c15f84ff`.

## Additive integration boundary

Keep the existing source layout stable:

| Existing piece | Role after adding Zama |
| --- | --- |
| `src/commit.js` | unchanged; paper-table commit-reveal primitive |
| `src/game.js` | unchanged core night engine, reusable as shared game logic |
| `src/opponents.js` | unchanged local rival simulation and personality reference |
| `src/ledger.js` | unchanged local dawn/grudge persistence for the paper table |
| Remix single-file build | unchanged frictionless distribution artifact; no wallet/FHE dependency |
| Separate web3 build/page | new Perfect Seal table sharing visual/game DNA but deployed outside Remix |
| `contracts/` or `packages/contracts/` | new additive Zama auction contract |
| `src/zama/` or equivalent adapter | new encryption/contract adapter used only by the web3 edition |

No migration of the existing game state, leaderboard, seeds, or localStorage
ledger is needed. The separation is deliberate: Remix publication guidance
favors a self-contained document and literal hosted assets, while the Zama flow
requires wallet access, network calls, relayer encryption, WASM/workers, and
chain configuration. Do not inject that surface into the Remix artifact.

## Demo concept

The judge-facing demo should not be “connect wallet and inspect a contract.”
It should be a tight scene:

1. Open the existing game and show one paper-table round for atmosphere.
2. Let the judge try the walletless practice table: same Vickrey loop, but the
   clerk can open every paper envelope.
3. Enter the real additive **Perfect Seal** web3 table and contrast that with a
   seal even the clerk cannot open.
4. Show how the masks behave differently when envelope forgery is impossible —
   especially Il Gobbo losing his suspected edge.
5. Show the lot and the noisy appraisal.
6. Submit an encrypted bid on Ethereum Sepolia.
7. Reveal that the transaction contains a ciphertext handle/proof, not a bid.
8. Close the lot.
9. Publicly decrypt winner + second price.
10. Show that losing bids were never published in plaintext during bidding.

For reliability, use pre-funded demo wallets and pre-seeded house bids. Do not
depend on four judges coordinating in real time.

## Four-day risk plan

This plan assumes Vickrey is the chosen path. It remains tightly timeboxed
because encrypted settlement is the hard risk and the deadline is close.

### Day 1 — cryptographic spike — COMPLETE / GREEN

- Implemented the fixed four-seat encrypted settlement proof of concept in
  `contracts/VickreyZamaAuction.sol`.
- Hardhat mock-coprocessor tests cover ordering, ties, second price, missing
  bids, lifecycle guards, and reveal permissions.
- The gate passed: proceed to the additive app shell and Sepolia deployment.

### Day 2 — additive app shell — COMPLETE / GREEN

- Deployed the contract to Ethereum Sepolia.
- Added the separate wallet-enabled Perfect Seal web3 page/build without
  mutating the Remix artifact.
- Implemented encrypted bid submission, settlement, public decryption, and
  ACL user-decryption through the Zama Relayer SDK.
- Seeded five reliable demo lots; four remain open after verification.
- Publicly hosted `dist-web3/` on Cloudflare Workers Static Assets with COOP/COEP headers.

### Day 3 — game UX — GREEN / REAL-WALLET PASS REMAINS

- Public hosting is complete on Cloudflare Workers Static Assets.
- The approved Perfect Seal Table redesign is implemented and publicly
  redeployed: fixed object-led auction stage, spatial masked opponents,
  physical open chair, sealed cipher envelopes, contextual bottom dock, and
  clerk evidence ledger.
- Ciphertext vs public reveal is legible and honest: cipher handles stay inside
  the ledger, public decryption fills only winner and second price, and losing
  bids remain sealed.
- Desktop, small-desktop/tablet, and phone states were browser-inspected with
  no document scroll or horizontal overflow.
- Signing comprehension is now explicit: encryption produces an inspectable
  unsigned cipher envelope before any wallet prompt; submission is a second,
  clearly labeled Sepolia transaction; optional own-bid verification is labeled
  as an EIP-712 read-only signature with no gas.
- A walletless practice table now teaches the contrast experientially: paper
  seals can all be opened by the clerk, while the Perfect Seal table exposes
  only winner and second price.
- The First Seal onboarding layer is deployed: behavior-led opponent
  introductions, causal practice verdicts, reactive character lines, adaptive
  reduction of scaffolding, accessible touch targets, and cryptographically
  honest Perfect Seal verdict copy.
- The Auctioneer's Lens/commission pass is deployed: focal-object camera
  direction, inspectable opponent/lot cards, generated lot art, private patron
  valuations, three-lot practice purse, profit/loss verdict hierarchy, larger
  mobile-readable type, collapsed first-time evidence, and zero-violation axe
  checks across the key states.
- Script the demo with deterministic wallets and fallback footage.
- Run one manual real-wallet extension pass before recording.

### Day 4 — submission assets

- Record the real-person 3-minute video.
- Publish the X thread/article.
- Run the deployed judge path once end to end before submitting.

## Risks and open questions

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Encrypted Vickrey settlement is complex | Sorting/ranking and second price are much harder than equality checks | Mock spike and real Sepolia/browser settlement are green; keep regression tests in CI/manual release checklist |
| Frontend hosting requirements | Relayer WASM performs best behind COOP/COEP; broken headers can silently disable cross-origin isolation | Cloudflare deployment is live and verified; re-check response headers after every redeploy/host change |
| FHE removes tampering | Tampering/accusation is the current dramatic engine | Present Zama table as a contrasting additive mode |
| Multiplayer input | Judges may not coordinate multiple players | Pre-seed house bids; disclose operator plaintext knowledge |
| Commit-reveal already exists | Judges may ask why FHE is necessary | Emphasize no reveal tx, no non-reveal griefing, encrypted settlement |
| Wallet friction | Existing Remix game is frictionless | Keep Zama table separate; offer walletless practice; split encryption from transaction signing; bounty demo uses scripted wallets |
| Remix platform constraints | Remix wants self-contained games; wallet/FHE needs network, WASM/workers, chain config | Ship a separate web3 edition instead of embedding in Remix |
| Tie behavior | Incorrect ties can invalidate settlement | Implemented earliest-seat-index rule with tie tests; product may later rotate seat priority |
| Second-price reveal leaks one losing value | Payment is necessarily public | Explain that this is inherent to Vickrey; bidder linkage can remain hidden |

## Fit assessment

| Criterion | Vickrey assessment |
| --- | --- |
| Meaningful confidentiality | Very strong — hidden bids are the game |
| Gameplay quality | Strong — polished, legible, dramatic local game |
| Zama implementation readiness | High — encrypted settlement is implemented, mock-tested, deployed, and browser-proven on Sepolia |
| Ethereum Sepolia readiness | High — contract deployed, browser loop proven, and public shell hosted/verified |
| Additive-product fit | Medium — easy to preserve existing game, hard to make chain mode central |
| Deadline feasibility | Medium-high — settlement, browser loop, and hosting are green; UX polish, real-wallet pass, video, and thread remain |
| Ceiling | Highest of the local candidates if the contract works |

## Recommendation

Vickrey is now the chosen Season 5 path. The choice is aligned if — and only
if — the work is framed as **The Perfect Seal**: a new chapter in the game's
exploration of hidden information and verification, not a blockchain port.

The additive constraint protects the existing game and creates a clear contrast
between social/paper verification and cryptographic/FHE settlement. It does not
reduce the hard technical part — designing, testing, deploying, and explaining a
correct encrypted second-price auction. The Day-1 encrypted settlement spike and
the Day-2 Sepolia/browser loop have both passed, and the public Cloudflare host
is verified. The project is now in the final Day-3/Day-4 lane: tighten the
judge-facing game presentation, run one real-wallet pass, and produce the
submission assets.
