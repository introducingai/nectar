# Nectar current scope and delivery plan

Updated 20 November 2026. This document supersedes the delivery status, priorities and open scope questions in PRD-original.md. Historical research is retained there; current ABI authority is ../src/INectar.sol.

## Verified repository baseline

Reviewed main at `56375f5a8ca5b883ac5616902c5bd3beb6a1e542` and open Playground PR #16 at `2db1b83c0e38b8abe4252987b67908064fe8a5d0`. Repository evidence is not a fresh chain verification.

| Area | Status and evidence |
| --- | --- |
| Fee-funded core | Implemented: market-aware INectar, notice bookkeeping, claims, curve example, curve-only builder-code router and ETH-quoted v4 hook. |
| SDK and board | Implemented on main: carrier reads, credit scans, economics estimates, guarded buy/sell simulation and demo runner. See CARRIER-SDK.md and CARRIER-DEMO.md. |
| Testnet execution | Operator-supplied buy/sell/credit/claim evidence recorded in TESTNET-MILESTONE-2026-11-15.md, using a dedicated test PoolManager on chain 46630. Not a canonical venue integration or production readiness claim. |
| Playground | Wallet execution is in open PR #16, not merged into main at this baseline. Review fixes exist; real wallet, replacement/cancellation and physical mobile-wallet acceptance remain pending in its review response. |
| Independent carrier | CARRIER-PILOT.md provides the runbook. No completed independent participant record was found in the reviewed baseline. |
| Directory and external adapters | Expansion remains planned; static examples or observed terms must not be described as verified native integrations. |
| WETH/stablecoins, splitters, hosted services | Planned extensions. Token-keyed base bookkeeping alone does not mean the ETH-only v4 path supports ERC-20 quote settlement. |

## Delivery order and acceptance

### 1. Close Playground acceptance and the independent pilot

Extend PR #16 and the existing pilot runbook; do not rebuild the SDK or execution flow.

- Record commit, chain, wallet/browser and receipts for a small protected buy, exact sell approval, sell, claim and final zero allowance/revoke.
- Exercise wallet rejection, wrong network, changed account/carrier, expired quote, failed minimum output, pending recovery, replacement/cancellation and physical mobile-wallet behavior. Separate simulated, submitted, confirmed, credited and paid states.
- Reconcile balances and liabilities at one block, retaining the documented dust and distinguishing solvent surplus from a deficit.
- Collect one independent developer's report using their own addresses, assistance required and an explicit integration follow-up or rejection. Operator success is not independent acceptance.
- Close only on recorded evidence. No participant recruitment, signing or acceptance is implied by this roadmap.

### 2. Verified offers and external-program adapters

Extend existing reads and board. Each offer needs chain, market/program address, version or code identity, payout asset, rate basis, beneficiary/eligibility, claim path, source URL, checked block/time and freshness status.

Use explicit guarantee classes: **native Nectar**, **observed external program**, and **funded campaign**. Native notice and same-transaction credit apply only where verified for that implementation. External terms report the actual program's mutability, eligibility and settlement; unknown notice is unknown, never a fabricated guarantee. Rates set as shares of fees must not be presented as shares of notional.

Acceptance: adapter fixtures against versioned evidence; changed/unknown deployments and stale reads become unavailable or clearly unverified; source changes and reconciliation failures are surfaced. Never promote a sample row to verified on appearance alone.

### 3. Assets, splitters and trader-first routing

- Add explicit WETH and selected stablecoin settlement to the existing implementation: token units/decimals, transfers, approvals, per-asset solvency and claims. Keep quote and payout in the same asset initially. Reject unsupported token behavior; test rounding, dust, failed transfers and cross-token isolation.
- Add an optional carrier payout splitter without changing one-carrier attribution in INectar. Version recipient weights, reserve earned allocations, specify rounding/dust, and ensure a failed recipient cannot consume another recipient's share.
- Compare executable routes for the same input/output assets and size, at a consistent snapshot. Enforce trader limits, fee/slippage disclosure, deadlines and supported-route checks first. Rank by trader net output using disclosed gas estimates where comparable; uncertain gas is explicit.
- Carrier compensation cannot make a worse trader route win. Use rewards only as a tie-breaker within a stated trader-approved equivalence tolerance. If comparisons are unavailable, do not claim best execution.
- Acceptance includes a deliberately higher-reward/worse-output route losing, stale quotes being rejected, and approval/claim costs not being hidden in earnings estimates.

### 4. Paid services around the existing SDK

Offer scoped integration work first, then hosted indexing, alerts and reconciliation as recurring services. Define supported chains/programs, freshness, service limits and pricing before selling. Measure actual delivery cost and a paid pilot; do not imply revenue already exists.

Indexing must handle checkpoints, reorg rollback, replay and duplicate events. Alerts distinguish posted/pending/effective terms, stale sources and accounting deficits. Reconciliation separates credits, claimable balances, payouts and retained dust per asset and source. Historical estimates remain labeled as estimates. Reuse the SDK and offer schema rather than creating a second accounting interpretation.

## Optional extension: Nectar Campaigns

Design proposal, not implemented or part of INectar. Separately funded rewards need a separate interface, escrow and accounting ledger. No campaign balance may back a native fee-funded liability or vice versa.

Publish campaign id, sponsor, asset, funded amount, eligibility/version, reward rule, start/end, remaining uncommitted budget, earned unpaid liabilities, paid rewards and refund rules. Define the authoritative earning event and duplicate prevention before implementation.

For each campaign and asset, tracked funding must equal paid rewards + refunded funds + earned unpaid liabilities + remaining uncommitted funds. Held backing must cover earned unpaid liabilities and remaining funds; unsolicited transfers are separately reconciled. Reserve rewards atomically when earned so concurrent claims cannot overcommit a budget.

Exhaustion ends new earning under explicitly disclosed rules; it cannot inherit an unconditional INectar notice guarantee. Already earned liabilities remain reserved and payable. Expiry stops new accrual, not payment of existing liabilities. Refund only unused, uncommitted funds after the disclosed close/finalization conditions; delayed evidence requires a settlement window before refund. Parameter changes cannot erase earned rewards.

Before implementation: decide eligibility verification, allocation under contention, claim/finalization timing and cancellation semantics. Acceptance must cover exhaustion races, duplicate accrual, late evidence, expiry boundaries, outstanding claims during refunds, failed transfers and per-campaign isolation.

## Later experiment: maintained liquidity

Reward eligible liquidity maintained for a defined duration, with its own funded accounting and manipulation analysis. Define time measurement, qualifying range/depth, valuation, withdrawals/re-entry and reward caps. Analyze flash funding, self-trading, related wallets, position splitting, range manipulation and funding/fee recapture. Measure participation; do not claim proof of incremental demand, unique users or organic volume.

## Product boundary

Keep the core interface focused on readable offers, attribution, earned credits and claims. Campaigns are opt-in and liquidity-duration rewards are a later experiment. General agent execution, market migrations, withdrawal-claim markets, leverage and chain infrastructure belong to separate products. This plan introduces no token requirement.
