# VICKREY Vision

## North star

**VICKREY is an epistemic masquerade: a tactile game about secrets, evidence,
and the social cost of verification.**

The auction is the stage, not the subject. The subject is hidden information:
what players know, what they merely suspect, what they can prove, what they
cannot prove, and how behavior changes when the technology of verification
changes.

Every opportunity pursued under this project should strengthen that thesis.
If an integration only adds chain, AI, multiplayer, or platform terminology
without changing how players reason about secrets and verification, it is not
aligned.

## Design pillars

### 1. Information is the merchandise

The lots are secret cargo: cipher keys, informers' names, ledgers that may be
false. Appraisals are noisy, hidden properties matter, whispers sell uncertain
knowledge, and bids encode beliefs. The player is always trading in incomplete
information.

### 2. Verification is gameplay, not paperwork

The paper table's central lesson is that detection is certain only when someone
verifies. Accusations, audits, bribes, false accusations, and unaudited crimes
make verification a social decision with cost and risk. A correct primitive is
not enough; institutions decide whether truth is actually checked.

### 3. Cryptography must be honest

When the game says a seal works, it works. `src/commit.js` is a real SHA-256
commitment scheme, not theatre. Future cryptographic integrations must preserve
that standard: the mechanics should teach the real security model, including
its limits.

### 4. Drama emerges from behavior

The Count, Donna Superba, and Il Gobbo are not skins. They are hypotheses the
player learns: how each values lots, how each reacts to pressure, who cheats,
who accuses, who remembers. Tells are information channels. Grudges and fear
make verification social history, not a stateless minigame.

### 5. The table must stay tactile

Wax, envelopes, coins, masks, candles, the lion's mouth. Dragging, stamping,
breaking, ringing. The interface is the metaphor. Avoid wallet-dashboard
aesthetics, command menus, and exposition dumps.

### 6. Technology changes the room

Paper seals do not prevent tampering; they make tampering detectable. A perfect
cryptographic seal changes the game: substitution disappears, and strategy
moves toward appraisal, posture, information buying, and bid shading. That
contrast is not a threat to the vision. It is the next chapter of it.

## The two tables

| Table | Trust technology | What the player learns |
| --- | --- | --- |
| **Paper table** — the existing game | Commitments plus social verification | Cheating is possible, evidence is partial, verification is costly, institutions matter |
| **Perfect-seal table** — proposed Zama mode | FHE encrypted bids and settlement | Cheating the envelope is impossible, yet hidden information and strategic uncertainty remain |

The perfect-seal table should dramatize the behavioral shift:

- **Il Gobbo** loses the advantage everyone suspected him of having. What does
  he become when the envelope cannot be rewritten?
- **Count Veridio** finally plays in a room whose rules match his ethics.
- **Donna Superba** still overbids; cryptography cannot cure vanity.

That is the aligned Zama story: not “we put the auction onchain,” but “the
same room behaves differently when the seal is perfect.”

## Opportunity lens

| Opportunity | Status | Alignment | Direction |
| --- | --- | --- | --- |
| Venice Game Jam / Remix launch | Completed foundation | Strong — proved the tactile paper table and frictionless browser/mobile format | Preserve as the canonical paper-table artifact |
| Zama Season 5 Confidential Gaming | Active deadline | Strong if additive — hidden bids and encrypted settlement are native to the vision | Build the perfect-seal table as a separate web3 edition; do not port or replace the Remix game |
| Remix leaderboards, achievements, cloud saves | Latent platform upgrade | Medium to strong — can preserve records and celebrate verification feats | Pursue after the active Zama spike; keep platform state separate from chain state |
| Remix multiplayer | Latent platform upgrade | Strong long-term — simultaneous hidden bids are naturally social | Do not combine with the first Zama deadline build; revisit after the settlement primitive works |
| Remix AI-app discovery | Latent distribution surface | Medium — useful if the listing metadata clearly communicates hidden-information play | Keep title/description/trailer honest; do not reshape the game for recommendation algorithms |
| Remix purchases | Unassigned | Conditional — cosmetics or ritual objects could fit; pay-for-information would change the ethics of the table and needs explicit design | Not part of the Zama path |
| Venice/private inference | Optional sponsor/tech thread | Conditional — aligned only if private inference deepens opponent psychology or hidden-state reasoning | Do not use as decoration or generic generated banter |
| Generic chain/NFT/payment integrations | Unassigned | Weak unless they change information or verification | Decline by default |

## Decision tests

Before pursuing a feature or opportunity, ask:

1. **Secret:** does it create or protect meaningful hidden information?
2. **Evidence:** does the player receive partial, interpretable evidence rather
   than noise?
3. **Verification:** is truth costly, bounded, delayed, or institutionally
   mediated in a way the player can reason about?
4. **Behavior:** does the mechanic change how characters or players act?
5. **Honesty:** does the cryptography/security model do what the fiction says
   it does?
6. **Tactility:** can the player feel the mechanic through the table rather
   than read about it?
7. **Additivity:** does it preserve the paper table while adding a new chapter?

If the answer is mostly no, the feature probably dilutes the vision.

## Current direction

The active direction is **The Perfect Seal**: an additive Zama FHEVM table
beside the existing paper-table game.

Important boundary: the Remix game should remain frictionless and
self-contained. Remix's own launch guidance emphasizes self-contained documents
and literal hosted assets, while wallet/FHEVM execution requires browser wallet
access, network calls, WASM/workers, and chain configuration. Therefore the
Zama edition should be a **separate web3 deployment sharing game logic and
presentation DNA**, not a wallet integration injected into the Remix build.

The immediate technical gate is the encrypted settlement spike. If encrypted
ranking, second-price payment, ties, and reveal permissions cannot be proven in
the Hardhat mock environment quickly, the opportunity should be narrowed or
deferred rather than allowed to distort the game.

## What VICKREY is not

- Not a generic auction game with a blockchain bolt-on.
- Not a wallet-first trading product.
- Not multiplayer for multiplayer's sake.
- Not an AI-generated banter machine.
- Not a commitment-scheme demo wearing a Venetian costume.
- Not a replacement of paper verification with “better cryptography” — it is a
  comparison of what different verification regimes do to behavior.
