# VICKREY agent notes

- Read `VISION.md` before changing product direction. The project is additive:
  preserve the self-contained Remix paper-table game; Zama/FHE work belongs in
  the separate Perfect Seal web3 edition.
- Contract verification: `npm test` (Hardhat + FHEVM mock coprocessor).
- Remix/browser artifact verification: `npm run build` (Vite single-file build).
- Perfect Seal web3 verification: `npm run build:web3`; local shell `npm run dev:web3` on :5199. Public deploy: `npm run deploy:web3` through `wrangler.jsonc` to Cloudflare Workers Static Assets.
- Compile contracts with `npm run compile`.
- Sepolia deployment metadata is in `deployments/sepolia.json` and is imported by the web3 build. If lots are re-seeded, rebuild the web3 shell before publishing it.
- The web3 server needs COOP/COEP headers for cross-origin isolation/relayer threads; `vite.web3.config.js` sets them for dev/preview, while `web3/public/_headers` is copied into `dist-web3/` and parsed by Cloudflare Workers Static Assets in production.
- Preserve the approved Perfect Seal Table web3 UX: a fixed full-viewport object-led auction stage, contextual bottom action dock, spatial chairs/envelopes, and clerk-style evidence ledger. Do not regress into a centered landing/dashboard, vertical seat-card stack, modal wallet flow, truncated-hash wallpaper, or large landing-page prologue. Keep proof details accessible without implying hidden bids are decryptable.
- Preserve the Auctioneer's Lens product architecture: one focal object at a time, transform/opacity-only camera motion, stable readable bottom action sheet, physical commission/verdict/inspection cards, inspectable opponent/lot objects, and progressive proof disclosure. Practice strategy depends on patron commission/valuation; do not regress verdicts into bare win/loss prose or treat overpaying as success.
- Key local verification evidence is in gitignored `.agent-screenshots/`; heavy verification can be offloaded to Daytona as described below.
- `scripts/visual-walkthrough.mjs <baseUrl> <outDir>` is the visual regression harness: Playwright drives the full practice loop at 390×844 and 1440×900 with mid-ritual captures, state-selector waits, a layout audit (clipping/typography floors/dock overflow), and a reduced-motion pass. It needs `playwright` installed (sandbox or local dev-dep). Hit-test failures in it are real user tap failures — treat them as bugs, not test noise.
- Do not put wallet keys, relayer credentials, or `.env` files in the repo.
  `.env` and `.env.remix` are gitignored; use local environment variables for Sepolia.
- `node_modules/` is large locally (~698MB after the FHEVM + Wrangler toolchain install; `@cloudflare/workerd-darwin-arm64` alone is ~160MB)
  but is disposable and reproducible from `package-lock.json`.
- Daytona is configured on this machine and is useful for CPU-heavy verification. A ready `node22` image exists; create a short-lived sandbox, copy the project without `node_modules`/dist/.env, run `npm ci` plus tests/builds there, then download only `dist-web3` for local `npx wrangler deploy --config wrangler.jsonc`. If copying a macOS tar, exclude or delete AppleDouble `._*` files and do not copy stale `artifacts/`/`cache/` into the sandbox. For downloading a built directory, tar it inside the sandbox and copy the single archive; recursive `daytona sandbox cp -r` download has produced `invalid tar header` on this Mac.
