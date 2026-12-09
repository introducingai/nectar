# Nectar: candidate integrations and markets

Updated 8 December 2026. Primary-source and market research compiled to guide pilot outreach, read-only adapter priority, and native `INectar` / `NectarHook` market adoption. No partnership, live integration, or revenue commitment is implied by listing a venue here.

## Core distinction: who pays and what Nectar proves

Every program in this catalog falls into one of three classes. Keep them separate in the offer directory, SDK and board:

| Class | Who pays | Attribution & settlement | What Nectar can provide |
| --- | --- | --- | --- |
| **Native Nectar (`INectar`)** | Market (out of its fee; trader price unchanged on that market) | Onchain `address carrier`, `hookData = abi.encode(carrier)`, or ERC-8021 router; same-tx credit + `claimNectar`; posted notice period | Standard onchain read (`nectarTerms`), solvency check, guarded simulation, carrier SDK |
| **Observed market-funded external program** | Market / protocol (from trading fees) | Program-specific (`hookData`, Trade WebSocket, referral registry, or launchpad locker) | Read-only offer card, local statement adapter, reconciliation report (`reconcileSettlements`), offline ML-DSA-65 signed export |
| **Trader-paid surcharge / builder code** | Trader (on top of base venue fee, up to user-approved cap or per-request bps) | Per-order builder address (`ApproveBuilderFee`), API fee parameter (`swapFeeRecipient`), or `FeeForwarder` | Reconciliation checker, multi-venue carrier accounting, transparent fee comparison against market-funded offers |

---

## Tier 1 — Immediate payout-reconciliation & adapter targets

These venues already pay third-party apps, bots or wallets per trade and expose documentation or APIs that can be reconciled against receiving accounts **without waiting for smart-contract audits or mainnet hook deployment**.

### 1. Hyperliquid Builder Codes (highest immediate volume & easiest public reconciliation)
- **Class:** Trader-paid builder code (perps & spot) + referral claim flow.
- **Why it matters now:** Builder-code orders accounted for roughly **12% of taker notional** across Hyperliquid perps and spot (Nov–Dec 2026, AWS Public Blockchain Data via [Castle Labs](https://castlelabs.io/research/hyperliquid)), with 100+ frontends, wallets and bots routing orders.
- **Documented terms:** User signs `ApproveBuilderFee` from main wallet (up to 10 active approvals, revocable). Caps: **0.1% on perps** (including HIP-3 perps) and **1% on spot** (and HIP-4 outcome markets). Since 28 October 2026, one order's builder fee can split across up to **5 sub-builders**. Builders require ≥ 100 USDC perps account value in standard account mode and claim via the referral reward claim process ([Hyperliquid Builder Codes docs](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/builder-codes), [Totalis check 3 Dec 2026](https://www.totalis.trade/blogs/hyperliquid/hyperliquid-builder-codes)).
- **Reconciliation feasibility (strong):** Three independent public sources require no partner approval to test:
  1. `POST https://api.hyperliquid.xyz/info` (`type: "referral"`) → `builderRewards` (USDC) and per-token `tokenToState`.
  2. `userFills` / daily LZ4 builder fill files → per-fill `builderFee` and `feeToken` (note: `fee` already includes `builderFee`; zero-fee builder-tagged rows omit `builderFee`).
  3. `maxBuilderFee` info query for user cap verification.
- **Status in repo:** Offline adapter added in `sdk/research/hyperliquid-builder.mjs` and CLI in `examples/hyperliquid-builder-report.mjs`, converting Hyperliquid `userFills` JSON directly into Nectar schema-1 `credits` statements for `reconcileSettlements`.
- **Concrete carrier outreach targets:** Mid-tail multi-venue frontends already reporting builder-code revenue publicly — e.g. **Jumper Perps** (DefiLlama Q4 2026 shows `$31.11K` Hyperliquid builder fees + `$17.19K` Lighter partner fees), **Totalis**, **Pocket Universe**, and smaller Telegram/web perps terminals.

### 2. Flaunch (Uniswap v4 hook with per-swap referrer)
- **Class:** Observed market-funded external program (Uniswap v4 hook).
- **Documented terms:** Flaunch natively supports **per-swap referrers** on its Uniswap v4 hook; referrers receive their referral fee in the unspecified swap token (ETH or paired asset) ([Setting a Swap Referrer](https://docs.flaunch.gg/guides/setting-a-swap-referrer), [flaunch-sdk](https://github.com/flayerlabs/flaunch-sdk)).
- **Why it fits Nectar:** Same architectural pattern as `NectarHook` (Uniswap v4 hook + per-swap referrer attribution). Ideal second read-only v4 adapter alongside Zora Coins.
- **Next technical step:** Capture one versioned mainnet/testnet swap receipt and build an offline receipt-to-credit normalizer for Flaunch's hook events.

### 3. Zora Coins (Uniswap v4 hook, v2.2.0+)
- **Class:** Observed market-funded external program (Uniswap v4 hook).
- **Documented terms:** Content Coins and Creator Coins use a unified **1% fee** split across creator, platform referral, **trade referral** (per-swap `abi.encode(address)` in `hookData`, matching `NectarHook`), protocol, Doppler, and 20% LP remint; rewards convert to ZORA. Trend Coins use 0.01% protocol-only ([Zora Hook System](https://docs.zora.co/coins/contracts/hook), [Earning Referral Rewards](https://docs.zora.co/coins/contracts/earning-referral-rewards)).
- **Status in repo:** Already listed in `research/programs.json` and the pilot board. Still needs one versioned swap receipt fixture from an active integrator to ship an adapter.

### 4. QFEX Builders
- **Class:** Observed market-funded external program (centralized/hybrid orderbook).
- **Documented terms:** Up to **50% share of eligible trading fees**, attributed via authenticated Trade WebSocket session ([QFEX Builders](https://www.qfex.com/builders), [Builder Settings API](https://docs.qfex.com/api-reference/rest/2026-10-29/user/builder-code-details)).
- **Status in repo:** Offline configuration reader exists (`sdk/research/qfex-builder.mjs`). Blocked on obtaining the shared settlement reference field connecting `user-trades` / builder credits to receiving payouts (follow-up ticket 502 in `docs/GO-TO-MARKET.md`).

### 5. Polymarket Builders Program
- **Class:** Observed builder attribution / fee & rebate program (prediction markets).
- **Documented terms:** Order routers and trading apps attach Builder API credentials for order attribution, builder fees/rebates, leaderboard visibility and gas-free relayer access ([Turnkey Polymarket Builders cookbook](https://docs.turnkey.com/solutions/cookbooks/polymarket-builders), [Polymarket US Fee Schedule](https://docs.polymarket.us/fees)).
- **Why it matters:** Prediction-market bots, analytics terminals and agent frontends are a fast-growing carrier cohort that needs independent reconciliation between attributed fills and disbursed builder payouts/grants.

### 6. Orderly Network (Builders, Perp Anything & Distributors)
- **Class:** Hybrid (builder-defined fee spread above base fees + 50% share of Orderly base taker fees on Perp Anything markets + Vanguard Distributor & Multilevel Affiliate programs).
- **Documented terms:** [Orderly Builders](https://orderly.network/docs/introduction/trade-on-orderly/builders), [Perp Anything](https://orderly.network/docs/build-on-omnichain/perp-anything/introduction), [Vanguard Distributor Program](https://orderly.network/docs/introduction/orderly-one/vanguard-distributor-program), [Affiliate Program](https://orderly.network/docs/introduction/be-a-broker/orderly-dex-affiliate-program-brokers-quick-guide).
- **Why it fits Nectar:** Multilevel affiliate/distributor splits create frequent reconciliation discrepancies between broker/distributor ledgers and receiving accounts — directly addressable with Nectar's two-statement payout checker.

---

## Tier 2 — Native `INectar` / `NectarHook` market adopters (supply side)

Once `NectarHook` is audited and ERC-20 quote settlement is added, the best native adopters are **markets competing for order flow without a BD team**.

### 1. Robinhood Chain challenger launchpads (strongest native hook wedge)
- **Market state (July–December 2026):**
  - Uniswap v2, v3, **v4**, and UniswapX launched on Robinhood Chain mainnet on 1 July 2026 ([Uniswap blog](https://blog.uniswap.org/robinhood-chain-is-live)), and **Uniswap v4 Aggregator Hooks** expanded to Ethereum, Base and Robinhood Chain on 1 December 2026.
  - **Pools.trade** (Uniswap Labs, launched 5 August 2026) charges **0% launchpad fee** (0.25% autocompounding LP fee, optional 0.05% creator share) ([Pools.trade announcement](https://blog.uniswap.org/pools-trade-a-new-way-to-launch-on-robinhood-chain)).
  - **Pons** upgraded to V2/V3 with ETH bonding curves and Uniswap v4 hooks (1% hook fee, 70% creator / 30% protocol; peaked at `$5.95M` single-day fees in September 2026) ([Pons V2/V3 overview](https://memetools.fun/blog/robinhood-chain-launchpads)).
  - **Challenger launchpads & venues** competing against Pons and Pools.trade: **LONG**, **PAIR**, **Flap**, **o1**, **LetsCash**, **hood.fun**, **NOXA**, and **Arcus** (24/7 stock tokens & perps on Robinhood Chain) ([Robinhood Chain Launchpads Compared](https://www.ponscopytrading.com/robinhood-chain-launchpads), [Arcus](https://arcus.xyz/)).
- **Hook transparency pain point:** Bitquery's September 2026 onchain census ([Uniswap v4 Hooks on Robinhood Chain: The 0% Fee That Costs 2%](https://bitquery.io/investigations/uniswap-v4-hooks-robinhood-chain)) exposed v4 hooks showing 0% pool fees while taking ~2% via hook fees. `NectarHook.feesOf(key)` + readable `INectar` terms directly answers that trust gap while letting smaller launchpads buy bot/wallet distribution with a posted, notice-protected carrier bounty.

### 2. Bankr Launch SDK (`@bankr/launch-sdk`)
- **Market state:** Shipped 25 November 2026 (`$5B+` historical token volume). Lets any developer deploy a custom launchpad on Bankr's Uniswap v4 hook with custom fee terms and `list-builder-launches` attribution ([OneBullex summary](https://www.onebullex.com/news/articles/bankr-opens-typescript-launch-sdk-to-developers-after-5-billion-token-volume)).
- **Nectar fit:** Launchpad operators spinning up niche launchpads on Bankr's hook need discoverability across wallets and trading agents — posting `INectar` terms (or an adapter over Bankr's hook config) puts them on one machine-readable board.

### 3. Clanker v4 / v5 & Doppler / UniDerp
- **Clanker v4/v5:** `ClankerHookStaticFee` and `ClankerHookDynamicFee` route fees via `ClankerFeeLocker`; creators can explicitly assign a share of trade taxes to an **integrator address** ([Clanker Creator Rewards & Fees](https://clanker.gitbook.io/documentation/tokens/creator-rewards-and-fees), [ClankerHook](https://clanker.gitbook.io/documentation/references/core-contracts/v4/clankerhook)).
- **Doppler & UniDerp:** Leading Uniswap v4 hook deployers on Base/multi-chain ([UniHooks](https://unihooks.com/)); **UniDerp** explicitly splits trading fees among creators, referrers, and platform inside a v4 hook.

---

## Tier 3 — Trader-paid aggregators & additional perp builder venues

Useful as **comparison benchmarks** and **paid reconciliation integrations** for apps that route across multiple venues. Always label trader-paid surcharges separately from market-funded bounties.

| Venue / Protocol | Fee / Attribution Mechanism | Primary Source | Reconciliation / Integration Fit |
| --- | --- | --- | --- |
| **Lighter** | Partner fees with trader-signed cap (Jumper Perps, Pocket Universe active) | [DefiLlama Jumper Perps](https://defillama.com/protocol/jumper-perps) | High — multi-venue perps frontends already combine Hyperliquid + Lighter |
| **Ostium** | Up to 50 bps builder fees attached per order on RWA perps | [Adbench review](https://adbench.io/ostium-affiliate-program-review/) | Medium — growing RWA perp carrier base |
| **dYdX Builder Codes** | Per-order embedded builder fees across 200+ perp markets | [dYdX Builder Codes](https://www.dydx.xyz/blog/builder-codes) | Medium — established wallets & terminals |
| **0x Swap API v2** | `swapFeeRecipient` + `swapFeeBps`/`swapFeePpm` + multi-recipient split (Apr 2026) + Trade Analytics API | [0x Monetize Docs](https://docs.0x.org/evm/0x-swap-api/guides/monetize-your-app-using-swap) | Medium — carrier reconciliation across multi-recipient splits |
| **LI.FI (`FeeForwarder` / `FeeCollector`)** | Integrator fee + `distributionFees[]` multi-recipient forwarding; legacy `FeeCollector` requires manual withdrawal | [LI.FI FeeForwarder](https://docs.li.fi/introduction/integrating-lifi/fee-forwarder) | Medium — cross-chain apps reconciling forwarded vs. legacy claimable fees |

---

## Strategic bridge: Base ERC-8021 Builder Codes & x402

Primary-source finding from [Base Builder Codes documentation](https://docs.base.org/specifications/builder-codes/overview):

> *"Use Builder Codes for attribution and analytics only. Don't build payouts, revenue splits or other app logic on the onchain Builder Codes registry. Minting codes onchain is currently paused, so your code may not be registered onchain... Payout addresses aren't set for any code, minted or not."*

**Why this validates Nectar's architecture:**
1. Apps, wallets (via [Privy's `dataSuffix` plugin](https://docs.privy.io/recipes/evm/base-builder-codes)), and AI agents (via **x402 Schema 2** since June 2026 and Celo `@celo/attribution-tags`) are already embedding ERC-8021 suffixes in calldata and querying them via [Coinbase CDP SQL API](https://docs.cdp.coinbase.com/data/sql-api/builder-codes) and Formo.
2. Yet **ERC-8021 on Base has no active onchain payout registry or readable fee-terms layer**.
3. Nectar's design — plain carrier payout addresses in `INectar` + optional ERC-8021 suffix parsing (`Suffix8021.sol` / `NectarRouter8021.sol`) — avoids depending on a paused registry while bridging ERC-8021-tagged apps to actual onchain fee terms and claims.

---

## Demand side: first carrier segments to recruit

Avoid starting with large terminals that already charge 0.95%–1.0% surcharges (Axiom, Photon, Trojan, GMGN) unless pitching **multi-venue fee reconciliation** rather than replacing their surcharge.

1. **Multi-venue perps/prediction frontends (for the paid payout-reconciliation pilot):** Teams already earning builder fees across 2+ venues (e.g., Hyperliquid + Lighter + Polymarket + QFEX) who have real settlement exports today and immediate accounting pain.
2. **AI trading agent frameworks & MCP wallets (for native `INectar` / carrier SDK):** **Coinbase AgentKit** ([github.com/coinbase/agentkit](https://github.com/coinbase/agentkit)), **ElizaOS**, **Bankr** bots, and x402-enabled trading agents. They select routes in code, often charge zero user surcharge, and benefit directly from one machine-readable `nectarTerms()` / JSON directory call.
3. **Privy-powered embedded-wallet apps on Base & Robinhood Chain:** Already attach ERC-8021 codes, have no negotiated referral deals, and want zero-surcharge monetization on swaps.

---

## Recommended 14-day integration & outreach sequence

1. **Days 1–3 (Hyperliquid + QFEX outreach):** Offer 5 active Hyperliquid or multi-venue builder frontends a free local reconciliation run using `examples/hyperliquid-builder-report.mjs` + `examples/payout-report.mjs` (plus follow up on QFEX ticket 502). Files stay local; return an ML-DSA-65 signed report if requested.
2. **Days 4–7 (One real builder reproduction):** Land one external builder's confirmed report with real (redacted) fills and receiving-account receipts, documenting any gap or missing field.
3. **Days 8–10 (First v4 external adapter):** Capture one real versioned swap receipt on **Flaunch** or **Zora Coins** (Base) and ship a matching offline normalizer next to `hyperliquid-builder.mjs` and `qfex-builder.mjs`.
4. **Days 11–14 (Robinhood Chain challenger launchpads):** Once `NectarHook` audit scoping and ERC-20 quote support are queued, approach 3 challenger launchpads on Robinhood Chain (`LONG`, `PAIR`, `Flap`, `hood.fun`, `NOXA`) with the transparency (`feesOf(key)`) + carrier-bounty pitch.
